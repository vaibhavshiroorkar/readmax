// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { FoliateView } from "../engine/foliate";
import { bookmarkPlace, firstWords } from "./place";

const PAGE =
  "<h1>Part two</h1>\n<p>It was a <i>dark</i> night.</p>\n<p>End.</p>";

function rangeFrom(selector: string, offset: number, inText = true) {
  document.body.innerHTML = PAGE;
  const element = document.querySelector(selector)!;
  const last = document.querySelector("p:last-child")!.firstChild!;
  const range = document.createRange();
  range.setStart(inText ? element.firstChild! : element, offset);
  range.setEnd(last, 4);
  return range;
}
const start = (r: Range) => [r.startContainer.nodeValue, r.startOffset];

describe("firstWords", () => {
  it("puts the spot a few letters into the first line", () => {
    const { words, spot } = firstWords(rangeFrom("h1", 0));
    expect(start(words)).toEqual(["Part two", 0]);
    expect(start(spot)).toEqual(["Part two", 4]);
  });

  it("skips the end of the paragraph above", () => {
    for (const left of [6, 8]) {
      const { words, spot } = firstWords(rangeFrom("h1", left));
      expect(start(words)).toEqual(["It was a ", 0]);
      expect(start(spot)).toEqual(["It was a ", 4]);
    }
  });

  it("finds the words of a range that starts at an element", () => {
    const { words } = firstWords(rangeFrom("p", 0, false));
    expect(start(words)).toEqual(["It was a ", 0]);
  });

  it("leaves a page without words as it is", () => {
    const range = rangeFrom("p:last-child", 3);
    expect(firstWords(range)).toEqual({ words: range, spot: range });
  });
});

it("keeps a title and the text below it apart in the list", () => {
  const range = rangeFrom("h1", 0);
  const view = {
    isFixedLayout: false,
    getCFI: (index: number, r: Range) => `cfi:${index}:${r.startOffset}`,
  } as FoliateView;
  const location = { cfi: "cfi", section: { current: 3, total: 9 }, range };
  expect(bookmarkPlace(view, location)).toMatchObject({
    cfi: "cfi:3:4",
    snippet: "Part two It was a dark night. End.",
  });
});
