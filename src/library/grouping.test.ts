import { describe, expect, it } from "vitest";
import type { BookEntry } from "./books";
import { authorNames, folderOf, groupBooks } from "./grouping";
import type { Folder, Shelf } from "./library";
import { displayTitle } from "./query";

let n = 0;
function book(over: Partial<BookEntry>): BookEntry {
  n += 1;
  return {
    hash: n.toString(16).padStart(32, "0"),
    path: "C:/b/x.epub",
    fileName: "x.epub",
    title: null,
    author: null,
    format: "epub",
    series: null,
    seriesIndex: null,
    seriesSource: null,
    pageCount: null,
    coverVersion: 0,
    addedAt: 0,
    lastOpened: 0,
    copies: 1,
    progress: null,
    shelves: [],
    tags: [],
    ...over,
  };
}

const titles = (bs: BookEntry[]) => bs.map(displayTitle);
const shelf = (id: number, name: string): Shelf => ({ id, name, createdAt: 0 });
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
      ["shelf:1", "Fiction", ["Both"]],
      ["shelf:2", "Loved", ["Both"]],
    ]);
    expect(titles(g.rest)).toEqual(["Loose"]);
    expect(g.restLabel).toBe("Not in a group");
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
