import { describe, expect, it } from "vitest";
import { addGroupBy } from "./groupBy";

type Grouping = {
  groupBy: (
    items: Iterable<unknown>,
    key: (x: never, i: number) => unknown,
  ) => never;
};

// WebViews before Chrome 117 have neither, and foliate-js reads every EPUB's
// metadata with them.
function oldEngine() {
  const object = {} as Grouping;
  const map = {} as Grouping;
  addGroupBy(object, map);
  return { object, map };
}

describe("addGroupBy", () => {
  it("groups any iterable into a plain object, in order", () => {
    const { object } = oldEngine();
    const items = new Set([1, 2, 3, 4]);
    const groups = object.groupBy(items, (n: number) =>
      n % 2 ? "odd" : "even",
    );
    expect({ ...(groups as object) }).toEqual({ odd: [1, 3], even: [2, 4] });
  });

  // foliate-js groups by the book's own element names, so a name such as
  // "constructor" must not meet Object.prototype.
  it("has no inherited keys", () => {
    const { object } = oldEngine();
    const groups = object.groupBy(["x"], () => "constructor");
    expect((groups as Record<string, unknown>).constructor).toEqual(["x"]);
    expect((groups as Record<string, unknown>).toString).toBeUndefined();
  });

  it("groups into a Map, null keys too", () => {
    const { map } = oldEngine();
    const groups = map.groupBy(["a", "b", "cc"], (s: string) =>
      s.length > 1 ? "long" : null,
    ) as Map<string | null, string[]>;
    expect([...groups]).toEqual([
      [null, ["a", "b"]],
      ["long", ["cc"]],
    ]);
  });

  it("leaves an engine that has them alone", () => {
    const own = () => "own";
    const object = { groupBy: own };
    const map = { groupBy: own };
    addGroupBy(object, map);
    expect(object.groupBy).toBe(own);
    expect(map.groupBy).toBe(own);
  });
});
