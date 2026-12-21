import type { FoliateBook, FoliateView } from "./foliate";

function hasType(el: Element, type: string) {
  const types =
    el.getAttributeNS("http://www.idpf.org/2007/ops", "type") ??
    el.getAttribute("epub:type");
  return (
    types?.split(/\s+/).includes(type) || el.matches(`[role~="doc-${type}"]`)
  );
}

function isReference(a: Element) {
  if (hasType(a, "backlink")) return false;
  if (hasType(a, "noteref")) return true;
  // Older EPUBs often only mark the reference with a superscript.
  return (
    (a.closest("sup") || a.querySelector("sup")) &&
    /^(?:\[?\d+\]?|\*+|\u2020|\u2021)$/.test(a.textContent.trim())
  );
}

function noteText(target: Element) {
  // Some links point to the return anchor at the start of the note.
  let block = target;
  while (
    block.matches("a, span, sup, sub, em, strong, i, b, small") &&
    !hasType(block, "footnote") &&
    !hasType(block, "endnote")
  ) {
    if (!block.parentElement) return "";
    block = block.parentElement;
  }
  if (block.matches("html, body, h1, h2, h3, h4, h5, h6")) return "";

  // Keep book markup out of the app document.
  const copy = block.cloneNode(true) as Element;
  copy.querySelectorAll("script, style, noscript").forEach((el) => el.remove());
  for (const link of copy.querySelectorAll("a")) {
    if (hasType(link, "backlink")) link.remove();
  }
  // Source line wrapping is not a paragraph break.
  const nodes = copy.ownerDocument.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    node.textContent = node.textContent?.replace(/\s+/g, " ") ?? "";
  }
  for (const el of copy.querySelectorAll("p, br, div, li")) el.after("\n");
  return copy.textContent.replace(/ *\n\s*/g, "\n").trim();
}

async function readNote(book: FoliateBook, href: string) {
  try {
    const dest = book.resolveHref?.(href);
    if (!dest) return "";
    const doc = await book.sections[dest.index]?.createDocument?.();
    const target = doc && dest.anchor(doc);
    return target ? noteText(target) : "";
  } catch {
    // Let the renderer try the original link if the chapter cannot be parsed.
    return "";
  }
}

export function listenForFootnotes(
  view: FoliateView,
  show: (text: string) => void,
  jump: (move: Promise<unknown>) => void,
) {
  let request = 0;
  const cancel = () => {
    request++;
  };
  function onLink(event: Event) {
    const id = ++request;
    const { a, href } = (event as CustomEvent<{ a: Element; href: string }>)
      .detail;
    if (!view.book.resolveHref || !/#.+/.test(href) || !isReference(a)) return;
    // Foliate checks cancellation before the chapter can finish loading.
    event.preventDefault();
    void readNote(view.book, href).then((text) => {
      if (id !== request) return;
      if (text) show(text);
      else jump(view.goTo(href));
    });
  }
  view.addEventListener("link", onLink);
  view.addEventListener("relocate", cancel);
  return () => {
    cancel();
    view.removeEventListener("link", onLink);
    view.removeEventListener("relocate", cancel);
  };
}
