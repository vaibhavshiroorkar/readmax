import { describe, expect, it } from "vitest";
import androidPaths from "./androidPaths.cases.json";
import {
  authorNames,
  folderOf,
  groupBooks,
  groupTiles,
  readable,
} from "./grouping";
import { findGroup, groupTree } from "./groupTree";
import type { Folder } from "./library";
import { displayTitle } from "./query";
import { book, shelf, titles } from "./testing";

const folder = (path: string): Folder => ({
  id: 1,
  path,
  addedAt: 0,
  lastScanAt: null,
  books: 0,
});
const none = { shelves: [], folders: [] };

describe("grouping", () => {
  it("groups shelves and lists books on none", () => {
    const both = book({ title: "Both", shelves: [1, 2] });
    const loose = book({ title: "Loose" });
    const g = groupBooks([both, loose], "groups", {
      shelves: [shelf(1, "Fiction"), shelf(2, "Loved")],
      folders: [],
    });
    expect(g.groups.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["group:Fiction", "Fiction", ["Both"]],
      ["group:Loved", "Loved", ["Both"]],
    ]);
    expect(titles(g.rest)).toEqual(["Loose"]);
    expect(g.restLabel).toBe("Not in a group");
  });

  it("shows top-level groups, counting the books below them", () => {
    const shelves = [
      shelf(1, "Fiction/Fantasy"),
      shelf(2, "Fiction/Crime"),
      shelf(3, "Empty"),
    ];
    const a = book({ title: "A", shelves: [1, 2] });
    const b = book({ title: "B", shelves: [2] });
    const g = groupBooks([a, b], "groups", { shelves, folders: [] });
    // "Fiction" has no row of its own; "Empty" has no books, so no tile.
    expect(g.groups.map((x) => [x.key, titles(x.books)])).toEqual([
      ["group:Fiction", ["A", "B"]],
    ]);
    const fiction = findGroup(groupTree(shelves), "Fiction");
    if (!fiction) throw new Error("no Fiction");
    expect(
      groupTiles([a, b], fiction.children).map((x) => [x.name, x.books.length]),
    ).toEqual([
      ["Crime", 2],
      ["Fantasy", 1],
    ]);
  });

  it("orders series books by number, unnumbered last", () => {
    const g = groupBooks(
      [
        book({ title: "Two", series: "S", seriesIndex: 2 }),
        book({ title: "Extra", series: "S" }),
        book({ title: "One", series: "S", seriesIndex: 1, progress: 1 }),
        book({ title: "Alone" }),
      ],
      "series",
      none,
    );
    expect(titles(g.groups[0].books)).toEqual(["One", "Two", "Extra"]);
    expect(displayTitle(g.groups[0].lead)).toBe("One");
    expect(g.groups[0].read).toBe(1);
    expect(titles(g.rest)).toEqual(["Alone"]);
    expect(g.restLabel).toBe("Not in a series");
  });

  it("splits author names", () => {
    expect(authorNames("Terry Pratchett & Neil Gaiman")).toEqual([
      "Terry Pratchett",
      "Neil Gaiman",
    ]);
    expect(authorNames("A; B and C")).toEqual(["A", "B", "C"]);
    expect(authorNames("Anderson")).toEqual(["Anderson"]);
    expect(authorNames("  ")).toEqual([]);
    expect(authorNames(null)).toEqual([]);
  });

  it("puts a two-author book under each author, once per tile", () => {
    const g = groupBooks(
      [
        book({ title: "Good Omens", author: "Pratchett & Gaiman" }),
        book({ title: "Mort", author: "Pratchett" }),
        book({ title: "Anon" }),
      ],
      "authors",
      none,
    );
    expect(g.groups.map((x) => [x.name, titles(x.books)])).toEqual([
      ["Gaiman", ["Good Omens"]],
      ["Pratchett", ["Good Omens", "Mort"]],
    ]);
    expect(titles(g.rest)).toEqual(["Anon"]);
    expect(g.restLabel).toBe("No author");
  });

  it("groups tags", () => {
    const g = groupBooks(
      [book({ title: "T", tags: ["b", "a"] }), book({ title: "U" })],
      "tags",
      none,
    );
    expect(g.groups.map((x) => x.key)).toEqual(["tag:a", "tag:b"]);
    expect(titles(g.rest)).toEqual(["U"]);
    expect(g.restLabel).toBe("No tags");
  });

  it("orders status tiles and leaves out empty ones", () => {
    const g = groupBooks(
      [
        book({ title: "Done", lastOpened: 5, progress: 1 }),
        book({ title: "New" }),
        book({ title: "Half", lastOpened: 5, progress: 0.5 }),
      ],
      "status",
      none,
    );
    expect(g.groups.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["status:notStarted", "Not started", ["New"]],
      ["status:reading", "Reading", ["Half"]],
      ["status:finished", "Finished", ["Done"]],
    ]);
    expect(g.rest).toEqual([]);
    const some = groupBooks([book({})], "status", none);
    expect(some.groups.map((x) => x.name)).toEqual(["Not started"]);
  });

  it("names folders on Windows", () => {
    const lib = [folder("C:\\Lib\\Books")];
    expect(folderOf("C:\\Lib\\Books\\Comics\\x.cbz", lib)).toBe("Books/Comics");
    expect(folderOf("C:\\Lib\\Books\\y.epub", lib)).toBe("Books");
    expect(folderOf("C:\\Lib\\Bookshelf\\z.epub", lib)).toBeNull();
  });

  it("names folders on Android", () => {
    const tree =
      "content://com.android.externalstorage.documents/tree/primary%3ABooks";
    const dune = `${tree}/document/primary%3ABooks%2FSci%20Fi%2FDune.epub`;
    expect(folderOf(dune, [folder(tree)])).toBe("Books/Sci Fi");
  });

  it("groups books by folder", () => {
    const g = groupBooks(
      [
        book({ title: "C", path: "C:\\Lib\\Books\\Comics\\c.cbz" }),
        book({ title: "R", path: "C:\\Lib\\Books\\r.epub" }),
      ],
      "folders",
      { shelves: [], folders: [folder("C:\\Lib\\Books")] },
    );
    expect(g.groups.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["folder:Books", "Books", ["R"]],
      ["folder:Books/Comics", "Books/Comics", ["C"]],
    ]);
  });
});

// The same cases run against logical() in src-tauri/src/library/source.rs.
describe("Android paths decode as in Rust", () => {
  for (const { uri, logical } of androidPaths)
    it(logical, () => expect(readable(uri)).toBe(logical));
});
