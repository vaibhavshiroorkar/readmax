import { describe, expect, it } from "vitest";
import type { Shelf } from "./library";
import { pickGroup, selectRange, toggle } from "./selection";

const shelf = (id: number, name: string): Shelf => ({ id, name, createdAt: 0 });
const shelves = [shelf(1, "Fiction"), shelf(2, "Sci-fi"), shelf(3, "Poems")];
const sorted = (s: Set<string>) => [...s].sort();

describe("selection", () => {
  it("toggles a book in and out", () => {
    const one = toggle(new Set(), "a");
    expect(sorted(one)).toEqual(["a"]);
    expect(sorted(toggle(one, "a"))).toEqual([]);
  });

  it("selects a range in either direction", () => {
    const order = ["a", "b", "c", "d"];
    expect(sorted(selectRange(new Set(), order, "b", "d"))).toEqual([
      "b",
      "c",
      "d",
    ]);
    expect(sorted(selectRange(new Set(["a"]), order, "d", "b"))).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("selects one book when the range has no start in this grid", () => {
    const order = ["a", "b"];
    expect(sorted(selectRange(new Set(), order, null, "b"))).toEqual(["b"]);
    expect(sorted(selectRange(new Set(), order, "z", "b"))).toEqual(["b"]);
  });

  it("filters groups and offers a new one only for a new name", () => {
    const fic = pickGroup(shelves, "fi");
    expect(fic.matches.map((s) => s.name)).toEqual(["Fiction", "Sci-fi"]);
    expect(fic.exact).toBeNull();
    expect(fic.canCreate).toBe(true);

    const same = pickGroup(shelves, " fiction ");
    expect(same.exact?.id).toBe(1);
    expect(same.canCreate).toBe(false);

    expect(pickGroup(shelves, "  ").canCreate).toBe(false);
    expect(pickGroup(shelves, "  ").matches).toHaveLength(3);
  });
});
