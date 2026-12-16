import { describe, expect, it } from "vitest";
import {
  booksIn,
  booksUnder,
  findGroup,
  flatten,
  groupPath,
  groupTree,
  parentPath,
  groupTiles,
  type GroupNode,
  ungrouped,
} from "./groupTree";
import { book, shelf, titles } from "./testing";

const paths = (nodes: GroupNode[]) => nodes.map((g) => g.path);

describe("group tree", () => {
  // The same cases as `group_paths_are_trimmed_by_level` in Rust (groups.rs).
  it("cleans a typed name level by level", () => {
    expect(groupPath(" Fiction// Fantasy / ")).toBe("Fiction/Fantasy");
    expect(groupPath("Poems")).toBe("Poems");
    expect(groupPath(" / ")).toBe("");
    expect(groupPath("")).toBe("");
  });

  it("builds the tree from names, with implied parents", () => {
    const tree = groupTree([
      shelf(1, "Poems"),
      shelf(2, "Fiction/Fantasy"),
      shelf(3, "Fiction/Crime"),
      shelf(4, "Fiction/Fantasy/Epic"),
    ]);
    expect(paths(tree)).toEqual(["Fiction", "Poems"]);
    const fiction = tree[0];
    expect(fiction.shelf).toBeNull();
    expect(fiction.name).toBe("Fiction");
    expect(paths(fiction.children)).toEqual([
      "Fiction/Crime",
      "Fiction/Fantasy",
    ]);
    expect(fiction.children[1].shelf?.id).toBe(2);
    expect(fiction.children[1].name).toBe("Fantasy");
    expect(paths(flatten(tree))).toEqual([
      "Fiction",
      "Fiction/Crime",
      "Fiction/Fantasy",
      "Fiction/Fantasy/Epic",
      "Poems",
    ]);
    expect(flatten(tree).map((g) => g.depth)).toEqual([0, 1, 1, 2, 0]);
  });

  it("orders siblings by hand, then the never placed ones by name", () => {
    const tree = groupTree([
      shelf(1, "Poems", 1),
      shelf(2, "Crime"),
      shelf(3, "Fiction", 0),
      shelf(4, "Art"),
      shelf(5, "Fiction/B", 0),
      shelf(6, "Fiction/A"),
    ]);
    expect(paths(tree)).toEqual(["Fiction", "Poems", "Art", "Crime"]);
    expect(paths(tree[0].children)).toEqual(["Fiction/B", "Fiction/A"]);
  });

  it("merges levels that differ only in case", () => {
    // Possible in a database from before 0.4.16, or from sync.
    const tree = groupTree([
      shelf(1, "Fiction/x"),
      shelf(2, "fiction/y"),
      shelf(3, "fiction"),
    ]);
    expect(paths(tree)).toEqual(["Fiction"]);
    expect(tree[0].ids).toEqual([3]);
    expect(paths(tree[0].children)).toEqual(["Fiction/x", "Fiction/y"]);
  });

  it("finds a group by path ignoring case, and its parent", () => {
    const tree = groupTree([shelf(1, "Fiction/Fantasy")]);
    expect(findGroup(tree, "fiction/FANTASY")?.shelf?.id).toBe(1);
    expect(findGroup(tree, "Fiction")?.shelf).toBeNull();
    expect(findGroup(tree, "Fiction/Crime")).toBeNull();
    expect(parentPath("Fiction/Fantasy/Epic")).toBe("Fiction/Fantasy");
    expect(parentPath("Fiction")).toBeNull();
  });

  it("counts a book once in a group and below it", () => {
    const tree = groupTree([
      shelf(1, "Fiction"),
      shelf(2, "Fiction/Fantasy"),
      shelf(3, "Poems"),
    ]);
    const both = book({ title: "Both", shelves: [1, 2] });
    const deep = book({ title: "Deep", shelves: [2] });
    const top = book({ title: "Top", shelves: [1] });
    const other = book({ title: "Other", shelves: [3] });
    const books = [both, deep, top, other];
    const fiction = tree[0];
    expect(titles(booksUnder(books, fiction))).toEqual(["Both", "Deep", "Top"]);
    expect(titles(booksIn(books, fiction))).toEqual(["Both", "Top"]);
  });
});

describe("group tiles", () => {
  const tree = groupTree([
    shelf(1, "Fiction"),
    shelf(2, "Fiction/Fantasy"),
    shelf(3, "Poems"),
  ]);
  const loose = book({ title: "Loose" });
  const dune = book({ title: "Dune", shelves: [1] });
  const hobbit = book({ title: "Hobbit", shelves: [2] });
  const odes = book({ title: "Odes", shelves: [3] });
  const both = book({ title: "Both", shelves: [1, 3] });
  const all = [loose, dune, hobbit, odes, both];

  it("keeps only books in no group at the top level", () => {
    expect(titles(ungrouped(all))).toEqual(["Loose"]);
  });

  it("previews a group's own books first, then its subgroups'", () => {
    const [fiction, poems] = groupTiles(tree, all);
    expect(fiction.node.path).toBe("Fiction");
    expect(titles(fiction.books)).toEqual(["Dune", "Both", "Hobbit"]);
    expect(fiction.count).toBe(3);
    // A book in two groups shows in both.
    expect(titles(poems.books)).toEqual(["Odes", "Both"]);
  });

  it("previews at most four books, in the order given", () => {
    const many = Array.from({ length: 6 }, (_, i) =>
      book({ title: `V${i + 1}`, shelves: [3] }),
    );
    const [, poems] = groupTiles(tree, [...many].reverse());
    expect(titles(poems.books)).toEqual(["V6", "V5", "V4", "V3"]);
    expect(poems.count).toBe(6);
  });

  // The user (2026-12-16): "keep preview order consistent". A tile shows
  // the books in the order its group shows them when opened.
  it("previews books in the order the opened group shows them", () => {
    const top = book({ title: "Top", shelves: [1] });
    const reversed = (_: unknown, own: typeof all) => [...own].reverse();
    const [fiction] = groupTiles(tree, [...all, top], 4, reversed);
    expect(titles(fiction.books)).toEqual(["Top", "Both", "Dune", "Hobbit"]);
  });

  it("lists every book under a tile, for placing it in sections", () => {
    const [fiction] = groupTiles(tree, all);
    expect(titles(fiction.members)).toEqual(["Dune", "Hobbit", "Both"]);
  });

  it("shows an empty group as a tile with no books", () => {
    const [tile] = groupTiles(groupTree([shelf(9, "Empty")]), all);
    expect(tile.books).toEqual([]);
    expect(tile.count).toBe(0);
  });
});
