import { describe, expect, it } from "vitest";
import { booksIn, findGroup, groupTree } from "./groupTree";
import {
  addPlace,
  addToPlace,
  copyGroup,
  migratePlaces,
  newPlaceGroup,
  orderInPlace,
  orderPlaceGroups,
  parsePlaces,
  placeView,
  removeInPlace,
  removePlaceGroup,
  renamePlaceGroup,
  toPlaceGroup,
  ungroupInPlace,
  type Place,
} from "./places";
import { book, shelf } from "./testing";

// The user (2026-12-21): "Remove inside a sub-library should only remove
// from there. Library groups should not affect the sub-library and vice
// versa."
describe("places hold their own groups", () => {
  const tree = groupTree([
    shelf(1, "NHK"),
    shelf(2, "Shows/Anime"),
    shelf(3, "Shows/Anime/Frieren"),
  ]);
  const dune = book({ title: "Dune" });
  const nhk = book({ title: "NHK 1", shelves: [1] });
  const anime = book({ title: "Anime 1", shelves: [2] });
  const frieren = book({ title: "Frieren 1", shelves: [3] });
  const library = [dune, nhk, anime, frieren];
  const empty = (name = "Mine"): Place => addPlace([], name, 1)[0];
  const at = (places: Place[]) => places[0];

  it("copies a library group, its subgroups and their books", () => {
    const node = findGroup(tree, "Shows/Anime")!;
    expect(copyGroup(node, library)).toEqual([
      { path: "Anime", books: [anime.hash] },
      { path: "Anime/Frieren", books: [frieren.hash] },
    ]);
  });

  it("shows its own groups as tiles with the library's books", () => {
    const p: Place = {
      ...empty(),
      books: [dune.hash],
      folders: [
        { path: "Anime", books: [anime.hash] },
        { path: "Anime/Frieren", books: [frieren.hash] },
      ],
    };
    const v = placeView(p, library);
    expect(v.tree.map((n) => n.path)).toEqual(["Anime"]);
    expect(v.tree[0].children.map((n) => n.path)).toEqual(["Anime/Frieren"]);
    expect(v.top.map((b) => b.title)).toEqual(["Dune"]);
    expect(booksIn(v.books, v.tree[0]).map((b) => b.title)).toEqual([
      "Anime 1",
    ]);
    // Every node has a row, so books can be added to any of them.
    expect(v.tree[0].shelf?.name).toBe("Anime");
  });

  it("gives an implied parent a row of its own", () => {
    const p = { ...empty(), folders: [{ path: "A/B", books: [] }] };
    const v = placeView(p, library);
    expect(v.tree[0].shelf?.name).toBe("A");
    expect(toPlaceGroup(v, v.tree[0].shelf!.id)).toBe("A");
  });

  it("drops from view a book that left the library", () => {
    const p = { ...empty(), books: ["gone", dune.hash] };
    expect(placeView(p, library).top).toEqual([dune]);
  });

  it("migrates library paths into copies, keeping the time", () => {
    const old: Place = { ...empty(), groups: ["NHK", "Shows/Anime", "Gone"] };
    const [p] = migratePlaces([old], tree, library);
    expect(p.folders).toEqual([
      { path: "NHK", books: [nhk.hash] },
      { path: "Anime", books: [anime.hash] },
      { path: "Anime/Frieren", books: [frieren.hash] },
    ]);
    // A group this device does not have yet waits for a later run.
    expect(p.groups).toEqual(["Gone"]);
    expect(p.updatedAt).toBe(old.updatedAt);
    const again = [p];
    expect(migratePlaces(again, groupTree([]), library)).toBe(again);
  });

  it("does not migrate before the library has loaded", () => {
    const old = [{ ...empty(), groups: ["NHK"] }];
    expect(migratePlaces(old, groupTree([]), [])).toBe(old);
  });

  it("reads a place from an older version as having no own groups", () => {
    const old: Partial<Place> = empty();
    delete old.folders;
    expect(parsePlaces([old])[0].folders).toEqual([]);
  });

  it("adds books to its own group, taking them off the top level", () => {
    let places = [{ ...empty(), books: [dune.hash] }];
    const id = places[0].id;
    places = newPlaceGroup(places, id, "Read", 2);
    places = addToPlace(places, id, { books: [dune.hash] }, 3, "Read");
    expect(at(places)).toMatchObject({
      books: [],
      folders: [{ path: "Read", books: [dune.hash] }],
      updatedAt: 3,
    });
  });

  it("moves a book between its groups", () => {
    let places = [
      {
        ...empty(),
        folders: [
          { path: "A", books: [dune.hash] },
          { path: "B", books: [] },
        ],
      },
    ];
    places = addToPlace(
      places,
      places[0].id,
      { books: [dune.hash] },
      2,
      "B",
      "A",
    );
    expect(at(places).folders).toEqual([
      { path: "A", books: [] },
      { path: "B", books: [dune.hash] },
    ]);
  });

  it("removes a book from the spot it is shown in only", () => {
    const base = {
      ...empty(),
      books: [dune.hash],
      folders: [
        { path: "A", books: [nhk.hash] },
        { path: "B", books: [nhk.hash] },
      ],
    };
    const [top] = removeInPlace([base], base.id, null, [dune.hash], 2);
    expect(top.books).toEqual([]);
    expect(top.folders).toEqual(base.folders);
    const [inA] = removeInPlace([base], base.id, "a", [nhk.hash], 3);
    expect(inA.folders).toEqual([
      { path: "A", books: [] },
      { path: "B", books: [nhk.hash] },
    ]);
    expect(inA.books).toEqual([dune.hash]);
  });

  it("ungroups to the place's top level, never out of the place", () => {
    const base = {
      ...empty(),
      folders: [
        { path: "A", books: [dune.hash, nhk.hash] },
        { path: "B", books: [nhk.hash] },
      ],
    };
    const [p] = ungroupInPlace([base], base.id, "A", [dune.hash, nhk.hash], 2);
    expect(p.folders).toEqual([
      { path: "A", books: [] },
      { path: "B", books: [nhk.hash] },
    ]);
    // nhk is still in B, so it stays there and not at the top.
    expect(p.books).toEqual([dune.hash]);
  });

  it("renames its group and the ones below it, merging into an existing one", () => {
    const base = {
      ...empty(),
      folders: [
        { path: "Anime", books: [anime.hash] },
        { path: "Anime/Frieren", books: [frieren.hash] },
        { path: "Shows", books: [dune.hash] },
      ],
    };
    const [p] = renamePlaceGroup([base], base.id, "anime", "Shows", 2);
    expect(p.folders).toEqual([
      { path: "Shows", books: [anime.hash, dune.hash] },
      { path: "Shows/Frieren", books: [frieren.hash] },
    ]);
  });

  it("removes its group and the ones below it from the place only", () => {
    const base = {
      ...empty(),
      folders: [
        { path: "Anime", books: [anime.hash] },
        { path: "Anime/Frieren", books: [frieren.hash] },
        { path: "Animals", books: [] },
      ],
    };
    const [p] = removePlaceGroup([base], base.id, "Anime", 2);
    expect(p.folders).toEqual([{ path: "Animals", books: [] }]);
  });

  it("is not changed by the library's groups", () => {
    const p: Place = {
      ...empty(),
      folders: [{ path: "Anime", books: [anime.hash] }],
    };
    // The library group was renamed and the book ungrouped there.
    const later = [{ ...anime, shelves: [] }, dune];
    const v = placeView(p, later);
    expect(v.tree.map((n) => n.path)).toEqual(["Anime"]);
    expect(booksIn(v.books, v.tree[0]).map((b) => b.hash)).toEqual([
      anime.hash,
    ]);
  });
});

// The user (2026-12-22): "Ability to reorder drag and drop inside sub
// library".
describe("order inside a place", () => {
  const empty = (): Place => addPlace([], "Mine", 1)[0];

  it("shows its groups in its own order, not by name", () => {
    const p = {
      ...empty(),
      folders: [
        { path: "Zen", books: [] },
        { path: "Art", books: [] },
      ],
    };
    expect(placeView(p, []).tree.map((n) => n.name)).toEqual(["Zen", "Art"]);
  });

  it("orders groups among their siblings, leaving the rest in place", () => {
    const base = {
      ...empty(),
      folders: [
        { path: "A", books: [] },
        { path: "B", books: [] },
        { path: "C", books: [] },
        { path: "A/x", books: [] },
      ],
    };
    const [p] = orderPlaceGroups([base], base.id, ["c", "A", "B"], 2);
    expect(p.folders.map((f) => f.path)).toEqual(["C", "A", "B", "A/x"]);
    expect(p.updatedAt).toBe(2);
  });

  it("gives an implied parent a row when it is ordered", () => {
    const base = {
      ...empty(),
      folders: [
        { path: "B", books: [] },
        { path: "A/x", books: [] },
      ],
    };
    const [p] = orderPlaceGroups([base], base.id, ["A", "B"], 2);
    expect(placeView(p, []).tree.map((n) => n.name)).toEqual(["A", "B"]);
  });

  it("keeps a book order per spot, synced with the place", () => {
    let places = [empty()];
    const id = places[0].id;
    places = orderInPlace(places, id, null, ["b", "a"], 2);
    places = orderInPlace(places, id, "Fiction", ["c"], 3);
    expect(places[0].order).toEqual({ "": ["b", "a"], fiction: ["c"] });
    expect(places[0].updatedAt).toBe(3);
  });

  it("carries a group's book order through a rename and drops it on remove", () => {
    const base: Place = {
      ...empty(),
      folders: [
        { path: "A", books: [] },
        { path: "A/x", books: [] },
      ],
      order: { a: ["1"], "a/x": ["2"], "": ["3"] },
    };
    const [renamed] = renamePlaceGroup([base], base.id, "A", "B", 2);
    expect(renamed.order).toEqual({ b: ["1"], "b/x": ["2"], "": ["3"] });
    const [removed] = removePlaceGroup([base], base.id, "A", 2);
    expect(removed.order).toEqual({ "": ["3"] });
  });

  it("reads a place without an order as having none", () => {
    const old: Partial<Place> = empty();
    delete old.order;
    expect(parsePlaces([old])[0].order).toEqual({});
  });
});
