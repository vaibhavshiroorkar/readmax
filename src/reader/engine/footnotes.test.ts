// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type { FoliateView } from "./foliate";
import { listenForFootnotes } from "./footnotes";
import { bookCss, HIDDEN_FOOTNOTES } from "./layout";
import { DEFAULT_SETTINGS } from "../settings/settings";

function fixture() {
  const doc = new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <body><aside id="n" epub:type="footnote">
        <p><a epub:type="backlink" href="ch.xhtml#ref">Back</a>First <em>line</em>.</p>
        <p>Second line.<script>bad()</script></p>
      </aside><p><a id="old" role="doc-backlink">1</a>Older note</p>
      <p>Unrelated</p>
      <aside id="side">An aside note.</aside>
      <div class="footnotes"><ol><li id="li3"><p>Listed note.</p></li></ol></div>
      <p id="short"><a href="ch.xhtml#ref4">4</a> Short note.</p>
      <a id="empty"></a><p>Note after an anchor.</p>
      <ol epub:type="rearnotes"><li><span id="rear" epub:type="rearnote">Rear note.</span> Rest.</li></ol>
      <div epub:type="footnote"><p id="multi">Part one.</p><p>Part two.</p></div>
      <p id="plain">Ordinary paragraph.</p></body></html>`,
    "application/xhtml+xml",
  );
  const show = vi.fn();
  const goTo = vi.fn(async () => {});
  const createDocument = vi.fn(async () => doc);
  const view = Object.assign(document.createElement("div"), {
    goTo,
    lastLocation: { cfi: "epubcfi(/6/2!/4/2)" },
    book: {
      sections: [{ id: "ch.xhtml" }, { id: "notes.xhtml", createDocument }],
      resolveHref: (href: string) => ({
        index: 1,
        anchor: (chapter: Document) =>
          chapter.getElementById(href.split("#")[1]),
      }),
    },
  });
  const stop = listenForFootnotes(
    view as unknown as FoliateView,
    show,
    vi.fn(),
  );
  function click(markup: string, href = "notes.xhtml#n") {
    const host = document.createElement("div");
    host.innerHTML = markup;
    const a = host.querySelector("a")!;
    a.id ||= "ref4";
    a.href = href;
    return view.dispatchEvent(
      new CustomEvent("link", { cancelable: true, detail: { a, href } }),
    );
  }
  return { click, show, goTo, createDocument, stop, view };
}

it.each(['epub:type="noteref"', 'role="doc-noteref"'])(
  "previews %s without moving the reader",
  async (attr) => {
    const { click, show, goTo } = fixture();
    expect(click(`<a ${attr}>1</a>`)).toBe(false);
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith(
        "First line.\nSecond line.",
        "notes.xhtml#n",
      ),
    );
    expect(goTo).not.toHaveBeenCalled();
  },
);

it("reads the paragraph around a superscript link's destination", async () => {
  const { click, show } = fixture();
  click("<sup><a>1</a></sup>", "notes.xhtml#old");
  await vi.waitFor(() =>
    expect(show).toHaveBeenCalledWith("Older note", "notes.xhtml#old"),
  );
});

it("leaves ordinary links, backlinks and chapter jumps to Foliate", () => {
  const { click, createDocument } = fixture();
  expect(click("<a>Chapter 2</a>")).toBe(true);
  expect(click('<a role="doc-backlink"><sup>1</sup></a>')).toBe(true);
  expect(click('<a role="doc-noteref">1</a>', "notes.xhtml")).toBe(true);
  expect(createDocument).not.toHaveBeenCalled();
});

it("follows the original link if the target is missing", async () => {
  const { click, show, goTo } = fixture();
  click("<a><sup>1</sup></a>", "notes.xhtml#missing");
  await vi.waitFor(() =>
    expect(goTo).toHaveBeenCalledWith("notes.xhtml#missing"),
  );
  expect(show).not.toHaveBeenCalled();
});

it.each(["relocate", "close"])(
  "ignores a late result after %s",
  async (reason) => {
    const { click, show, goTo, stop, view } = fixture();
    click('<a role="doc-noteref">1</a>');
    if (reason === "close") stop();
    else relocate(view, "epubcfi(/6/4!/4/2)");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(show).not.toHaveBeenCalled();
    expect(goTo).not.toHaveBeenCalled();
  },
);

function relocate(view: Element, cfi: string) {
  view.dispatchEvent(new CustomEvent("relocate", { detail: { cfi } }));
}

// Android fires relocate on a tap with the page unchanged (seen 2026-12-22).
it("keeps the note when relocate leaves the page where it was", async () => {
  const { click, show, view } = fixture();
  click('<a role="doc-noteref">1</a>');
  relocate(view, "epubcfi(/6/2!/4/2)");
  await vi.waitFor(() => expect(show).toHaveBeenCalled());
});

// EPUB 2 books rarely mark the link, so the note's own place decides.
it.each([
  ["[2]", "side", "An aside note."],
  ["3", "li3", "Listed note."],
  ["4", "short", "4 Short note."],
])("previews unmarked link %s by its target", async (text, id, note) => {
  const { click, show, goTo } = fixture();
  expect(click(`<a>${text}</a>`, `notes.xhtml#${id}`)).toBe(false);
  await vi.waitFor(() =>
    expect(show).toHaveBeenCalledWith(note, `notes.xhtml#${id}`),
  );
  expect(goTo).not.toHaveBeenCalled();
});

it("follows an unmarked short link whose target is not a note", async () => {
  const { click, show, goTo } = fixture();
  click("<a>5</a>", "notes.xhtml#plain");
  await vi.waitFor(() =>
    expect(goTo).toHaveBeenCalledWith("notes.xhtml#plain"),
  );
  expect(show).not.toHaveBeenCalled();
});

it.each([
  ["empty", "Note after an anchor."],
  ["rear", "Rear note."],
  ["multi", "Part one.\nPart two."],
])("reads the whole note around target %s", async (id, note) => {
  const { click, show } = fixture();
  click('<a epub:type="noteref">1</a>', `notes.xhtml#${id}`);
  await vi.waitFor(() =>
    expect(show).toHaveBeenCalledWith(note, `notes.xhtml#${id}`),
  );
});

it("hides EPUB 3 footnotes in the text, as they open in a sheet", () => {
  const doc = new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
        <aside epub:type="footnote">Note</aside><aside role="doc-footnote">Note</aside>
        <aside epub:type="sidebar">Kept</aside><p epub:type="footnote">Kept</p></body></html>`,
    "application/xhtml+xml",
  );
  const hidden = [...doc.querySelectorAll("aside, p")].map((el) =>
    el.matches(HIDDEN_FOOTNOTES),
  );
  expect(hidden).toEqual([true, true, false, false]);
  expect(bookCss(DEFAULT_SETTINGS, "x")).toContain(
    `${HIDDEN_FOOTNOTES} { display: none !important; }`,
  );
});
