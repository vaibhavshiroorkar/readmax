import { describe, expect, it } from "vitest";
import { dropBefore, nearest } from "./tierDrag";

/** Covers of 50 by 80 with gaps of 10, four in a line. */
const boxes = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    left: (i % 4) * 60,
    top: Math.floor(i / 4) * 90,
    width: 50,
    height: 80,
  }));

describe("the book nearest to the pointer", () => {
  it("takes the near half of a cover", () => {
    expect(nearest(boxes(3), 65, 40)).toEqual({ at: 1, after: false });
    expect(nearest(boxes(3), 105, 40)).toEqual({ at: 1, after: true });
  });

  it("looks in the pointer's line before a nearer cover in the next", () => {
    // Right of a short second line: after its last book, not in line one.
    expect(nearest(boxes(6), 220, 95)).toEqual({ at: 5, after: true });
    expect(nearest(boxes(6), 220, 75)).toEqual({ at: 3, after: true });
  });

  it("takes the nearest line above, below and between lines", () => {
    expect(nearest(boxes(6), 5, -50)).toEqual({ at: 0, after: false });
    expect(nearest(boxes(6), 5, 500)).toEqual({ at: 4, after: false });
    expect(nearest(boxes(6), 5, 82)).toEqual({ at: 0, after: false });
    expect(nearest(boxes(6), 5, 88)).toEqual({ at: 4, after: false });
  });

  it("finds none in an empty row", () => {
    expect(nearest([], 5, 5)).toBeNull();
  });
});

describe("the book a dropped one stands in front of", () => {
  const row = ["a", "b", "c", "d"];

  it("is the one beside the pointer, or the next one", () => {
    expect(dropBefore(row, "x", { at: 1, after: false })).toBe("b");
    expect(dropBefore(row, "x", { at: 1, after: true })).toBe("c");
    expect(dropBefore(row, "x", { at: 3, after: true })).toBeNull();
    expect(dropBefore([], "x", null)).toBeNull();
  });

  it("is never the dragged book itself", () => {
    // After a comes b, which is being dragged to the front of c... from d.
    expect(dropBefore(["a", "x", "c"], "x", { at: 0, after: false })).toBe("a");
    expect(dropBefore(["a", "x", "c"], "x", { at: 2, after: true })).toBeNull();
  });

  // A pointless write would get a new time and win over a real move made on
  // another device.
  it("is undefined where the book already stands", () => {
    for (const [at, after] of [
      [0, true],
      [1, false],
      [1, true],
      [2, false],
    ] as const)
      expect(dropBefore(["a", "x", "c"], "x", { at, after })).toBeUndefined();
    expect(dropBefore(["a", "x"], "x", { at: 0, after: true })).toBeUndefined();
    expect(dropBefore(["x"], "x", { at: 0, after: false })).toBeUndefined();
  });

  it("gives every place in a row, as the store then shows it", () => {
    for (const hash of [...row, "x"])
      for (let at = 0; at < row.length; at++)
        for (const after of [false, true]) {
          const before = dropBefore(row, hash, { at, after });
          const rest = row.filter((h) => h !== hash);
          const to =
            before === undefined
              ? row.indexOf(hash)
              : before === null
                ? rest.length
                : rest.indexOf(before);
          rest.splice(to, 0, hash);
          // The dropped book stands on the asked side of its neighbour.
          if (row[at] !== hash)
            expect(Math.sign(rest.indexOf(hash) - rest.indexOf(row[at]))).toBe(
              after ? 1 : -1,
            );
          expect(new Set(rest).size).toBe(rest.length);
        }
  });
});
