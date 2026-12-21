import type { FoliateBook, FoliateView, RelocateDetail } from "./foliate";

const NOTE_TYPES = ["footnote", "endnote", "rearnote", "note"];
const NOTE_LISTS = ["footnotes", "endnotes", "rearnotes"];
const INLINE = "a, span, sup, sub, em, strong, i, b, small, big";
// Class or id names EPUB 2 books give a notes section: "footnotes", "notes".
const NOTES_NAME = /(?:^|[\s_-])(?:foot|end|rear)?notes?(?:$|[\s_-])/i;
// A note with a back-link is short; a longer target is a passage.
const SHORT_NOTE = 1000;

function hasType(el: Element, type: string) {
  const types =
    el.getAttributeNS("http://www.idpf.org/2007/ops", "type") ??
    el.getAttribute("epub:type");
  return (
    types?.split(/\s+/).includes(type) || el.matches(`[role~="doc-${type}"]`)
  );
}

const isNote = (el: Element) =>
  el.matches("aside") || NOTE_TYPES.some((type) => hasType(el, type));

const isNoteList = (el: Element) =>
  NOTE_LISTS.some((type) => hasType(el, type)) ||
  NOTES_NAME.test(el.id) ||
  NOTES_NAME.test(el.getAttribute("class") ?? "");

function isRaised(el: Element | null) {
  if (!el) return false;
  if (el.matches("sup")) return true;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  return ["super", "top", "text-top"].includes(style?.verticalAlign ?? "");
}

/** The link is marked as a note reference, or set raised like one. */
function isReference(a: Element) {
  if (hasType(a, "noteref")) return true;
  const raised =
    isRaised(a) ||
    isRaised(a.parentElement) ||
    (a.children.length === 1 && isRaised(a.children[0]));
  return (
    raised && /^(?:\[?\d+\]?|\*+|\u2020|\u2021)$/.test(a.textContent.trim())
  );
}

/** Short link text like "12" or "[3]", a note number in an unmarked book.
 *  Its target decides whether it is one. */
const mightBeReference = (a: Element) => /^\S{1,6}$/.test(a.textContent.trim());

/** The element that holds the whole note the target sits in. */
function noteBlock(target: Element) {
  // Some links point to the return anchor at the start of the note.
  let block = target;
  let inline = target;
  while (block.matches(INLINE) && !isNote(block)) {
    if (!block.parentElement) return null;
    inline = block;
    block = block.parentElement;
  }
  // An empty anchor right before the note: <a id="n1"/><p>Note</p>.
  if (block.matches("body")) {
    const next = inline.nextElementSibling;
    return next && !next.matches(INLINE) ? next : null;
  }
  if (block.matches("html, h1, h2, h3, h4, h5, h6")) return null;
  // A note of several paragraphs: the target is the first one.
  for (let up = block.parentElement; up; up = up.parentElement) {
    if (up.matches("body") || isNoteList(up)) break;
    if (isNote(up)) return up;
  }
  return block;
}

/** Whether an unmarked link's target looks like a note: inside a note or a
 *  notes section, or short with a link back to the reference. */
function isNoteTarget(block: Element, link: Element) {
  for (let el: Element | null = block; el; el = el.parentElement) {
    if (el.matches("body")) break;
    if (isNote(el) || isNoteList(el)) return true;
  }
  if (block.textContent.length > SHORT_NOTE) return false;
  const back = link.id ? `#${link.id}` : null;
  return [...block.querySelectorAll("a")].some(
    (a) =>
      hasType(a, "backlink") ||
      (back !== null && (a.getAttribute("href") ?? "").endsWith(back)),
  );
}

function noteText(block: Element) {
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

/** The note's text, or "" when the link should be followed instead. An
 *  unmarked link is previewed only if its target looks like a note. */
async function readNote(book: FoliateBook, href: string, unmarked?: Element) {
  try {
    const dest = book.resolveHref?.(href);
    if (!dest) return "";
    const doc = await book.sections[dest.index]?.createDocument?.();
    const target = doc && dest.anchor(doc);
    const block = target && noteBlock(target);
    if (!block || (unmarked && !isNoteTarget(block, unmarked))) return "";
    return noteText(block);
  } catch {
    // Let the renderer try the original link if the chapter cannot be parsed.
    return "";
  }
}

export function listenForFootnotes(
  view: FoliateView,
  show: (text: string, href: string) => void,
  jump: (move: Promise<unknown>) => void,
) {
  let request = 0;
  let place: string | undefined;
  const cancel = () => {
    request++;
  };
  // Android fires relocate on a tap even when the page stays put.
  const onRelocate = (event: Event) => {
    if ((event as CustomEvent<RelocateDetail>).detail.cfi !== place) cancel();
  };
  function onLink(event: Event) {
    const id = ++request;
    place = view.lastLocation?.cfi;
    const { a, href } = (event as CustomEvent<{ a: Element; href: string }>)
      .detail;
    if (!view.book.resolveHref || !/#.+/.test(href)) return;
    if (hasType(a, "backlink")) return;
    const marked = isReference(a);
    if (!marked && !mightBeReference(a)) return;
    // Foliate checks cancellation before the chapter can finish loading.
    event.preventDefault();
    void readNote(view.book, href, marked ? undefined : a).then((text) => {
      if (id !== request) return;
      if (text) show(text, href);
      // Foliate's own handling of a link is this same goTo.
      else jump(view.goTo(href));
    });
  }
  view.addEventListener("link", onLink);
  view.addEventListener("relocate", onRelocate);
  return () => {
    cancel();
    view.removeEventListener("link", onLink);
    view.removeEventListener("relocate", onRelocate);
  };
}
