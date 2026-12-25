// @vitest-environment jsdom
/// <reference lib="dom" />
// A jump to a spot goes by the boxes of its range. A page with only a picture
// gives a range without any, and foliate then stayed on the blank strip
// before the chapter (an AZW3 cover on the emulator, 2026-12-25).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { patchFoliate } from "./foliatePatches.ts";

const source = readFileSync(
  // jsdom replaces the global URL, so build the path without it.
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../vendor/foliate-js/paginator.js",
  ),
  "utf-8",
);
const code = patchFoliate("vendor/foliate-js/paginator.js", source)!;
const top = code.slice(0, code.indexOf("const selectionIsBackward"));
const anchorRects = new Function(`${top}\nreturn anchorRects`)() as (
  anchor: unknown,
) => ArrayLike<DOMRect> | undefined;

function pictureRange(rects: DOMRect[]) {
  document.body.innerHTML = `<div> <svg><image/></svg></div>`;
  const div = document.querySelector("div")!;
  div.getBoundingClientRect = () => new DOMRect(12, 0, 362, 500);
  const range = document.createRange();
  range.setStart(div, 0);
  range.setEnd(document.querySelector("image")!, 0);
  range.getClientRects = () => rects as unknown as DOMRectList;
  return range;
}

it("takes the box of the element when the range has none", () => {
  const rects = anchorRects(pictureRange([]))!;
  expect(Array.from(rects, (r) => r.left)).toEqual([12]);
});

it("keeps the range's own boxes when it has some", () => {
  const own = new DOMRect(400, 0, 50, 20);
  expect(Array.from(anchorRects(pictureRange([own]))!)).toEqual([own]);
});

it("leaves a fraction or no anchor to foliate", () => {
  expect(anchorRects(0.5)).toBeUndefined();
  expect(anchorRects(null)).toBeUndefined();
});

it("is what a jump uses", () => {
  expect(code).toContain("const rects = anchorRects(anchor)");
});
