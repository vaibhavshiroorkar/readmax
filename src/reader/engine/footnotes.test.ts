// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type { FoliateView } from "./foliate";
import { listenForFootnotes } from "./footnotes";

function fixture() {
  const doc = new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <body><aside id="n" epub:type="footnote">
        <p><a epub:type="backlink" href="ch.xhtml#ref">Back</a>First <em>line</em>.</p>
        <p>Second line.<script>bad()</script></p>
      </aside><p><a id="old" role="doc-backlink">1</a>Older note</p>
      <p>Unrelated</p></body></html>`,
    "application/xhtml+xml",
  );
  const show = vi.fn();
  const goTo = vi.fn(async () => {});
  const createDocument = vi.fn(async () => doc);
  const view = Object.assign(document.createElement("div"), {
    goTo,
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
      expect(show).toHaveBeenCalledWith("First line.\nSecond line."),
    );
    expect(goTo).not.toHaveBeenCalled();
  },
);

it("reads the paragraph around a superscript link's destination", async () => {
  const { click, show } = fixture();
  click("<sup><a>1</a></sup>", "notes.xhtml#old");
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith("Older note"));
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
    else view.dispatchEvent(new Event("relocate"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(show).not.toHaveBeenCalled();
    expect(goTo).not.toHaveBeenCalled();
  },
);
