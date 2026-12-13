import { describe, expect, it } from "vitest";
import {
  booksIn,
  booksUnder,
  findGroup,
  flatten,
  groupPath,
  groupTree,
  parentPath,
  type GroupNode,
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
