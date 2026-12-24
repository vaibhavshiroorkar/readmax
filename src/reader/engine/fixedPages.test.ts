// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { layerText, pageDocument, pagesInView } from "./fixedPages";
import type { FoliateView } from "./foliate";

/** Pages 0 | 1 2 | 3 4, as foliate lays out a book with a cover. */
function viewOf(hidden: "none" | "left") {
  const sections = [0, 1, 2, 3, 4];
  const frames = ["left", "right"].map((side) => {
    const element = document.createElement("div");
    if (side === hidden) element.style.display = "none";
    const frame = document.createElement("iframe");
    element.append(frame);
    document.body.append(element);
    return { doc: frame.contentDocument! };
  });
  const view = {
    book: { sections },
    renderer: {
      getContents: () => frames,
      getSpreadOf: (s: number | undefined) =>
        s === undefined
          ? undefined
          : { index: Math.ceil(s / 2), side: s % 2 ? "left" : "right" },
    },
  } as unknown as FoliateView;
  return { view, frames };
}

describe("pagesInView", () => {
  it("names both pages of a spread, whichever foliate reports", () => {
    const { view } = viewOf("none");
    expect(pagesInView(view, 1)).toEqual([1, 2]);
    expect(pagesInView(view, 4)).toEqual([3, 4]);
  });

  it("names one page in portrait, where the other is hidden", () => {
    expect(pagesInView(viewOf("left").view, 2)).toEqual([2]);
  });

  it("finds the document of either page", () => {
    const { view, frames } = viewOf("none");
    expect(pageDocument(view, 1)).toBe(frames[0].doc);
    expect(pageDocument(view, 2)).toBe(frames[1].doc);
  });
});

describe("layerText", () => {
  it("keeps the words of two lines apart", () => {
    const doc = new DOMParser().parseFromString(
      '<div class="textLayer"><span>It was a</span><br><span>dark night</span></div>',
      "text/html",
    );
    expect(layerText(doc)).toBe("It was a dark night");
  });

  it("is empty for a comic page or no page", () => {
    expect(layerText(document)).toBe("");
    expect(layerText(null)).toBe("");
  });
});
