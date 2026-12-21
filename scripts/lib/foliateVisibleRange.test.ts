// @vitest-environment jsdom
/// <reference lib="dom" />
// The visible range after each page turn is what foliate saves as the
// reader's position. These tests run foliate's own getVisibleRange and the
// patched one on the same laid-out document and require the same range on
// every page, while the patched one measures far fewer nodes.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { patchFoliate } from "./foliatePatches.ts";

type Rect = { left: number; right: number; top: number; bottom: number };
type MapRect = (r: DOMRect) => { left: number; right: number };
type GetVisibleRange = (
  doc: Document,
  start: number,
  end: number,
  mapRect: MapRect,
) => Range;

const source = readFileSync(
  // jsdom replaces the global URL, so build the path without it.
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../vendor/foliate-js/paginator.js",
  ),
  "utf-8",
).replaceAll("\r\n", "\n");

/** getVisibleRange and its helpers: the top of paginator.js, run alone so
 *  the upstream and patched copies can sit side by side. */
function load(code: string): GetVisibleRange {
  const top = code.slice(0, code.indexOf("const selectionIsBackward"));
  return new Function(`${top}\nreturn getVisibleRange`)() as GetVisibleRange;
}
const upstream = load(source);
const patched = load(patchFoliate("vendor/foliate-js/paginator.js", source)!);

/**
 * A fake layout: text runs one pixel per character from x = 0, in document
 * order, the way paginated columns read once foliate maps them. Images are
 * 40 px wide; hidden elements have an empty rect, as in a browser.
 */
class Layout {
  text = new Map<Text, number>();
  boxes = new Map<Element, Rect>();
  measured = 0;
  width = 0;

  readonly doc: Document;
  /** Screen x of a logical x: identity, or mirrored for right-to-left. */
  readonly toScreen: (x: number) => number;

  constructor(doc: Document, toScreen: (x: number) => number = (x) => x) {
    this.doc = doc;
    this.toScreen = toScreen;
    this.walk(doc.body);
  }

  private walk(node: Node): Rect | null {
    if (node.nodeType === 3) {
      const t = node as Text;
      this.text.set(t, this.width);
      const r = {
        left: this.width,
        right: this.width + t.length,
        top: 0,
        bottom: 20,
      };
      this.width += t.length;
      return r;
    }
    const el = node as Element;
    if (el.localName === "img") {
      const r = {
        left: this.width,
        right: this.width + 40,
        top: 0,
        bottom: 20,
      };
      this.width += 40;
      this.boxes.set(el, r);
      return r;
    }
    if (el.getAttribute?.("hidden") !== null && el.localName !== "body") {
      this.boxes.set(el, { left: 0, right: 0, top: 0, bottom: 0 });
      return null;
    }
    let box: Rect | null = null;
    for (const child of Array.from(node.childNodes)) {
      const r = this.walk(child);
      if (!r) continue;
      const left: number = box ? Math.min(box.left, r.left) : r.left;
      const right: number = box ? Math.max(box.right, r.right) : r.right;
      box = { left, right, top: 0, bottom: 20 };
    }
    const r = box ?? { left: this.width, right: this.width, top: 0, bottom: 0 };
    this.boxes.set(el, r);
    return r;
  }

  private screen(r: Rect): DOMRect {
    if (r.right === r.left && r.bottom === r.top)
      return new DOMRect(0, 0, 0, 0);
    const a = this.toScreen(r.left);
    const b = this.toScreen(r.right);
    return new DOMRect(
      Math.min(a, b),
      r.top,
      Math.abs(b - a),
      r.bottom - r.top,
    );
  }

  elementRect(el: Element): DOMRect {
    this.measured++;
    const r = this.boxes.get(el);
    if (!r) throw new Error(`no box for <${el.localName}>`);
    return this.screen(r);
  }

  rangeRect(range: Range): DOMRect {
    this.measured++;
    const node = range.startContainer;
    if (node !== range.endContainer || node.nodeType !== 3)
      throw new Error("the fake layout measures ranges inside one text node");
    const x = this.text.get(node as Text)!;
    return this.screen({
      left: x + range.startOffset,
      right: x + range.endOffset,
      top: 0,
      bottom: 20,
    });
  }
}

let layout: Layout;
const saved = {
  element: Element.prototype.getBoundingClientRect,
  range: Range.prototype.getBoundingClientRect,
  rects: Range.prototype.getClientRects,
};
beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return layout.elementRect(this);
  };
  Range.prototype.getBoundingClientRect = function (this: Range) {
    return layout.rangeRect(this);
  };
  Range.prototype.getClientRects = function (this: Range) {
    return [layout.rangeRect(this)] as unknown as DOMRectList;
  };
});
afterEach(() => {
  Element.prototype.getBoundingClientRect = saved.element;
  Range.prototype.getBoundingClientRect = saved.range;
  Range.prototype.getClientRects = saved.rects;
});

/** A chapter of nested sections and paragraphs of uneven length, with
 *  images, empty anchors, hidden notes, whitespace and a style element. */
function chapter(paragraphs = 300, sections = true): Document {
  const doc = document.implementation.createHTMLDocument("chapter");
  doc.head.innerHTML = "<style>p { margin: 0 }</style>";
  const parts: string[] = [];
  for (let i = 0; i < paragraphs; i++) {
    if (sections && i % 25 === 0)
      parts.push(i ? "</section><section>" : "<section>");
    const words = Array.from(
      { length: 8 + ((i * 7) % 60) },
      (_, w) => `w${i}x${w}`,
    );
    parts.push(`\n  <p><a id="p${i}"></a>${words.join(" ")}</p>`);
    if (i % 9 === 4) parts.push(`<p><img alt="">${"<i>caption</i>"}</p>`);
    if (i % 13 === 6) parts.push(`<aside hidden>note ${i}</aside>`);
    if (i % 17 === 3) parts.push(`<style>.x{}</style>`);
  }
  doc.body.innerHTML = parts.join("") + (sections ? "</section>" : "");
  return doc;
}

function describeRange(r: Range) {
  const name = (n: Node) =>
    n.nodeType === 3
      ? `#text "${n.nodeValue!.slice(0, 12)}"`
      : `<${(n as Element).localName}>`;
  return `${name(r.startContainer)}:${r.startOffset} - ${name(r.endContainer)}:${r.endOffset}`;
}

const PAGE = 300;

/**
 * The patched range must start where foliate's does: a saved place lands on
 * the page of its range's first box. The end must match too, with one
 * exception. foliate counts a hidden element's empty box, at x = 0, as
 * visible on a chapter's first page, and stretched the range to the last
 * hidden element in the file. The patch stops at the real end of the page.
 */
function expectSameRange(
  doc: Document,
  start: number,
  end: number,
  mapRect: MapRect,
) {
  const want = upstream(doc, start, end, mapRect);
  const got = patched(doc, start, end, mapRect);
  const where = `page ${start}-${end}`;
  expect(got.startContainer, where).toBe(want.startContainer);
  expect(got.startOffset, where).toBe(want.startOffset);
  const end0 = want.endContainer as Element;
  if (end0.nodeType === 1 && end0.hasAttribute("hidden")) {
    expect(start, `${where}: only the first page sees hidden boxes`).toBe(0);
    expect(got.comparePoint(end0, 0), where).toBe(1);
    return;
  }
  expect(describeRange(got), where).toBe(describeRange(want));
}

function pages(width: number) {
  const out: [number, number][] = [];
  for (let start = 0; start < width; start += PAGE)
    out.push([start, start + PAGE]);
  return out;
}

describe("patched getVisibleRange", () => {
  it("finds the same range as foliate's on every page, left to right", () => {
    const doc = chapter();
    layout = new Layout(doc);
    const identity: MapRect = (r) => r;
    for (const [start, end] of pages(layout.width))
      expectSameRange(doc, start, end, identity);
  });

  it("finds the same range on every page of a right-to-left book", () => {
    // foliate maps an RTL page's rects back to left-to-right. A hidden
    // element's empty rect then maps past the page: it must not end the walk.
    const doc = chapter();
    layout = new Layout(doc);
    const px = layout.width;
    layout = new Layout(doc, (x) => px - x);
    const rtl: MapRect = ({ left, right }) => ({
      left: px - right,
      right: px - left,
    });
    for (const [start, end] of pages(px)) expectSameRange(doc, start, end, rtl);
  });

  it("finds the same range when pages are cut in the middle of words", () => {
    const doc = chapter(80);
    layout = new Layout(doc);
    const identity: MapRect = (r) => r;
    for (let start = 0; start < layout.width; start += 137)
      expectSameRange(doc, start, start + 137, identity);
  });

  it("ends the first page at its own last word, not at a hidden note", () => {
    const doc = chapter();
    layout = new Layout(doc);
    const range = patched(doc, 0, PAGE, (r) => r);
    expect(range.endContainer.nodeType).toBe(3);
    const x = layout.text.get(range.endContainer as Text)! + range.endOffset;
    expect(x).toBeGreaterThan(PAGE - 20);
    expect(x).toBeLessThanOrEqual(PAGE + 1);
  });

  it("stops measuring once it is past the page", () => {
    // foliate measured every element to the end of the file: 166 ms per
    // turn for Alice on the emulator. Near the start of a long chapter only
    // the nodes up to the page should be measured. Gutenberg's chapters are
    // flat runs of paragraphs, with no sections to skip whole.
    const doc = chapter(1000, false);
    layout = new Layout(doc);
    const identity: MapRect = (r) => r;
    upstream(doc, 3 * PAGE, 4 * PAGE, identity);
    const before = layout.measured;
    layout.measured = 0;
    patched(doc, 3 * PAGE, 4 * PAGE, identity);
    expect(layout.measured).toBeLessThan(before / 10);
  });

  it("still finds the last page of a chapter", () => {
    const doc = chapter();
    layout = new Layout(doc);
    const identity: MapRect = (r) => r;
    const last = Math.floor(layout.width / PAGE) * PAGE;
    expectSameRange(doc, last, last + PAGE, identity);
    const range = patched(doc, last, last + PAGE, identity);
    expect(range.endContainer.nodeValue).toContain("w299x");
  });
});
