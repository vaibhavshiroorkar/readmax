import { describe, expect, it } from "vitest";
import { motion, type Spots } from "./gridMotion";

const spots = (entries: [string, number, number][]): Spots =>
  new Map(entries.map(([k, x, y]) => [k, { x, y }]));

describe("grid motion", () => {
  it("moves each item from its old place, and fades in the new ones", () => {
    const before = spots([
      ["a", 0, 0],
      ["b", 100, 0],
      ["c", 200, 0],
    ]);
    // a dropped after c; d added.
    const after = spots([
      ["b", 0, 0],
      ["c", 100, 0],
      ["a", 200, 0],
      ["d", 0, 150],
    ]);
    expect(motion(before, after)).toEqual({
      moved: [
        { key: "b", dx: 100, dy: 0 },
        { key: "c", dx: 100, dy: 0 },
        { key: "a", dx: -200, dy: 0 },
      ],
      entered: ["d"],
    });
  });

  it("leaves still items and sub-pixel rounding alone", () => {
    const before = spots([
      ["a", 0, 0],
      ["b", 100.4, 0],
    ]);
    const after = spots([
      ["a", 0, 0],
      ["b", 100, 0.5],
    ]);
    expect(motion(before, after)).toEqual({ moved: [], entered: [] });
  });

  it("closes the gap a removed item leaves", () => {
    const before = spots([
      ["a", 0, 0],
      ["b", 100, 0],
    ]);
    const after = spots([["b", 0, 0]]);
    expect(motion(before, after).moved).toEqual([{ key: "b", dx: 100, dy: 0 }]);
  });
});
