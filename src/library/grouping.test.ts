import { describe, expect, it } from "vitest";
import androidPaths from "./androidPaths.cases.json";
import { authorNames, bookSections, folderOf, readable } from "./grouping";
import { groupTiles, groupTree, type GroupTile } from "./groupTree";
import type { Folder } from "./library";
import { book, shelf, titles } from "./testing";

const folder = (path: string): Folder => ({
  id: 1,
  path,
  addedAt: 0,
  lastScanAt: null,
  books: 0,
});
const noFolders: Folder[] = [];

describe("grouping", () => {
  it("keeps the current book order in a series section", () => {
    const g = bookSections(
      [
        book({ title: "Two", series: "S", seriesIndex: 2 }),
        book({ title: "Extra", series: "S" }),
        book({ title: "One", series: "S", seriesIndex: 1, progress: 1 }),
        book({ title: "Alone" }),
      ],
      "series",
      noFolders,
    );
    expect(titles(g[0].books)).toEqual(["Two", "Extra", "One"]);
    expect(titles(g[1].books)).toEqual(["Alone"]);
    expect(g[1].name).toBe("Not in a series");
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
    const g = bookSections(
      [
        book({ title: "Good Omens", author: "Pratchett & Gaiman" }),
        book({ title: "Mort", author: "Pratchett" }),
        book({ title: "Anon" }),
      ],
      "authors",
      noFolders,
    );
    expect(g.map((x) => [x.name, titles(x.books)])).toEqual([
      ["Gaiman", ["Good Omens"]],
      ["Pratchett", ["Good Omens", "Mort"]],
      ["No author", ["Anon"]],
    ]);
  });

  it("groups tags", () => {
    const g = bookSections(
      [book({ title: "T", tags: ["b", "a"] }), book({ title: "U" })],
      "tags",
      noFolders,
    );
    expect(g.map((x) => x.key)).toEqual(["tag:a", "tag:b", "rest"]);
    expect(titles(g[2].books)).toEqual(["U"]);
    expect(g[2].name).toBe("No tags");
  });

  it("orders status tiles and leaves out empty ones", () => {
    const g = bookSections(
      [
        book({ title: "Done", lastOpened: 5, progress: 1 }),
        book({ title: "New" }),
        book({ title: "Half", lastOpened: 5, progress: 0.5 }),
      ],
      "status",
      noFolders,
    );
    expect(g.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["status:notStarted", "Not started", ["New"]],
      ["status:reading", "Reading", ["Half"]],
      ["status:finished", "Finished", ["Done"]],
    ]);
    const some = bookSections([book({})], "status", noFolders);
    expect(some.map((x) => x.name)).toEqual(["Not started"]);
  });

  it("puts a book marked by hand under its mark, whatever its progress", () => {
    const half = { lastOpened: 5, progress: 0.5 };
    const g = bookSections(
      [
        book({ title: "New" }),
        book({ title: "Skimmed", ...half, readMark: "finished" }),
        book({ title: "Again", ...half, progress: 1, readMark: "toRead" }),
        book({ title: "Paper", readMark: "finished" }),
        book({ title: "Half", ...half }),
      ],
      "status",
      noFolders,
    );
    expect(g.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["status:toRead", "To read", ["Again"]],
      ["status:notStarted", "Not started", ["New"]],
      ["status:reading", "Reading", ["Half"]],
      ["status:finished", "Finished", ["Skimmed", "Paper"]],
    ]);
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
    const g = bookSections(
      [
        book({ title: "C", path: "C:\\Lib\\Books\\Comics\\c.cbz" }),
        book({ title: "R", path: "C:\\Lib\\Books\\r.epub" }),
      ],
      "folders",
      [folder("C:\\Lib\\Books")],
    );
    expect(g.map((x) => [x.key, x.name, titles(x.books)])).toEqual([
      ["folder:Books", "Books", ["R"]],
      ["folder:Books/Comics", "Books/Comics", ["C"]],
    ]);
  });
});

describe("group tiles in sections", () => {
  const names = (tiles: GroupTile[]) => tiles.map((t) => t.node.name);
  const novel = book({ title: "Loose", tags: ["Light Novels"] });
  const series = [
    book({ title: "Vol 1", tags: ["Light Novels"], shelves: [1] }),
    book({ title: "Vol 2", tags: ["Light Novels", "Fav"], shelves: [1] }),
  ];
  const plain = book({ title: "Plain", shelves: [2] });
  const tiles = groupTiles(
    groupTree([shelf(1, "Re:Zero"), shelf(2, "Misc"), shelf(3, "Empty")]),
    [novel, ...series, plain],
  );

  it("puts a tile in every section its books are in", () => {
    const g = bookSections([novel], "tags", noFolders, tiles);
    expect(g.map((x) => [x.name, names(x.tiles), titles(x.books)])).toEqual([
      ["Fav", ["Re:Zero"], []],
      ["Light Novels", ["Re:Zero"], ["Loose"]],
      ["No tags", ["Misc"], []],
    ]);
  });

  it("leaves a group with no books out of every section", () => {
    const g = bookSections([], "tags", noFolders, tiles);
    expect(g.flatMap((x) => names(x.tiles))).not.toContain("Empty");
  });

  it("keeps status order for a section holding only tiles", () => {
    const g = bookSections(
      [book({ title: "Done", lastOpened: 5, progress: 1 })],
      "status",
      noFolders,
      tiles,
    );
    expect(g.map((x) => [x.name, names(x.tiles)])).toEqual([
      ["Not started", ["Misc", "Re:Zero"]],
      ["Finished", []],
    ]);
  });
});

// The same cases run against logical() in src-tauri/src/library/source.rs.
describe("Android paths decode as in Rust", () => {
  for (const { uri, logical } of androidPaths)
    it(logical, () => expect(readable(uri)).toBe(logical));
});
