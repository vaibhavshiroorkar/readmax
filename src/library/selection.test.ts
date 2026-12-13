import { describe, expect, it } from "vitest";
import { flatten, groupTree } from "./groupTree";
import { pickGroup, selectRange, toggle } from "./selection";
import { shelf } from "./testing";

const nodes = flatten(
  groupTree([
    shelf(1, "Fiction"),
    shelf(2, "Sci-fi"),
    shelf(3, "Poems"),
    shelf(4, "Novels/Crime"),
  ]),
);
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
    const fic = pickGroup(nodes, "fi");
    expect(fic.matches.map((g) => g.path)).toEqual(["Fiction", "Sci-fi"]);
    expect(fic.exact).toBeNull();
    expect(fic.canCreate).toBe(true);

    const same = pickGroup(nodes, " fiction ");
    expect(same.exact?.shelf?.id).toBe(1);
    expect(same.canCreate).toBe(false);

    expect(pickGroup(nodes, "  ").canCreate).toBe(false);
    expect(pickGroup(nodes, "  ").matches).toHaveLength(5);
  });

  it("matches nested paths and names a new nested group", () => {
    expect(pickGroup(nodes, "crime").matches.map((g) => g.path)).toEqual([
      "Novels/Crime",
    ]);
    // An implied parent is an exact match: picking it makes its row.
    const novels = pickGroup(nodes, "novels");
    expect(novels.exact?.path).toBe("Novels");
    expect(novels.exact?.shelf).toBeNull();

    const typed = pickGroup(nodes, " Novels // Fantasy ");
    expect(typed.name).toBe("Novels/Fantasy");
    expect(typed.canCreate).toBe(true);
    // Parent levels take their existing case, as the store will save them.
    expect(pickGroup(nodes, "novels/crime/x").name).toBe("Novels/Crime/x");
  });
});
