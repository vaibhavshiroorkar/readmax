import { describe, expect, it } from "vitest";
import type { BookEntry } from "./books";
import {
  allTags,
  booksFor,
  coverTone,
  COVER_TONES,
  displayTitle,
  groupSeries,
  matches,
} from "./query";

function book(over: Partial<BookEntry>): BookEntry {
  return {
    hash: "0".repeat(32),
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

describe("library query", () => {
  it("falls back to the file name for the title", () => {
    expect(displayTitle(book({ fileName: "Saga 01.cbz" }))).toBe("Saga 01");
    expect(displayTitle(book({ title: "Dune" }))).toBe("Dune");
  });

  it("sorts titles naturally and ignores leading articles", () => {
    const bs = [
      book({ title: "Vol 10" }),
      book({ title: "The Hobbit" }),
      book({ title: "Vol 2" }),
      book({ title: "a Game of Thrones" }),
    ];
    expect(titles(booksFor(bs, { kind: "all" }, "", "title"))).toEqual([
      "a Game of Thrones",
      "The Hobbit",
      "Vol 2",
      "Vol 10",
    ]);
  });

  it("searches every word across title, author, series and tags", () => {
    const b = book({
      title: "Leviathan Wakes",
      author: "James S. A. Corey",
      series: "The Expanse",
      tags: ["sci-fi"],
    });
    expect(matches(b, "expanse corey")).toBe(true);
    expect(matches(b, "SCI-FI")).toBe(true);
    expect(matches(b, "expanse tolkien")).toBe(false);
    expect(matches(b, "  ")).toBe(true);
  });

  it("continue reading leaves out books whose file is missing", () => {
    const here = book({ title: "Here", lastOpened: 5, progress: 0.3 });
    const gone = book({
      title: "Gone",
      lastOpened: 9,
      progress: 0.5,
      copies: 0,
    });
    expect(
      titles(booksFor([here, gone], { kind: "reading" }, "", "title")),
    ).toEqual(["Here"]);
  });

  it("views: reading, missing, duplicates, shelf, tag", () => {
    const reading = book({ title: "R", lastOpened: 5, progress: 0.4 });
    const done = book({ title: "D", lastOpened: 9, progress: 1 });
    const gone = book({ title: "G", copies: 0, shelves: [7] });
    const twice = book({ title: "T", copies: 2, tags: ["x"] });
    const all = [reading, done, gone, twice];
    expect(titles(booksFor(all, { kind: "reading" }, "", "title"))).toEqual([
      "R",
    ]);
    expect(titles(booksFor(all, { kind: "missing" }, "", "title"))).toEqual([
      "G",
    ]);
    expect(titles(booksFor(all, { kind: "duplicates" }, "", "title"))).toEqual([
      "T",
    ]);
    expect(
      titles(booksFor(all, { kind: "shelf", id: 7 }, "", "title")),
    ).toEqual(["G"]);
    expect(
      titles(booksFor(all, { kind: "tag", tag: "x" }, "", "title")),
    ).toEqual(["T"]);
  });

  it("groups series by number, unnumbered last", () => {
    const bs = [
      book({ title: "Two", series: "S", seriesIndex: 2 }),
      book({ title: "Extra", series: "S" }),
      book({ title: "One", series: "S", seriesIndex: 1, progress: 1 }),
      book({ title: "Alone" }),
    ];
    const [g] = groupSeries(bs);
    expect(titles(g.books)).toEqual(["One", "Two", "Extra"]);
    expect(displayTitle(g.lead)).toBe("One");
    expect(g.read).toBe(1);
    expect(
      titles(booksFor(bs, { kind: "seriesBooks", name: "S" }, "", "added")),
    ).toEqual(["One", "Two", "Extra"]);
  });

  it("lists tags once, sorted", () => {
    expect(
      allTags([book({ tags: ["b", "a"] }), book({ tags: ["a"] })]),
    ).toEqual(["a", "b"]);
  });

  it("gives each book a stable cover tone", () => {
    const h = "d43e595bc343230278262018d2f198cf";
    expect(coverTone(h)).toBe(coverTone(h));
    expect(COVER_TONES).toContain(coverTone("zz"));
  });
});
