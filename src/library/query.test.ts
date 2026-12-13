import { describe, expect, it } from "vitest";
import {
  booksFor,
  coverTone,
  COVER_TONES,
  DEFAULT_SORT,
  displayTitle,
  matches,
} from "./query";
import { book, titles } from "./testing";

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

  it("opens on the book read last, then the unopened ones by title", () => {
    expect(DEFAULT_SORT).toBe("opened");
    const old = book({ title: "Old", lastOpened: 5 });
    const now = book({ title: "Now", lastOpened: 9 });
    const b = book({ title: "B" });
    const a = book({ title: "A" });
    expect(
      titles(booksFor([b, old, a, now], { kind: "all" }, "", DEFAULT_SORT)),
    ).toEqual(["Now", "Old", "A", "B"]);
  });

  it("views: missing, duplicates", () => {
    const done = book({ title: "D", lastOpened: 9, progress: 1 });
    const gone = book({ title: "G", copies: 0, shelves: [7] });
    const twice = book({ title: "T", copies: 2, tags: ["x"] });
    const all = [done, gone, twice];
    expect(titles(booksFor(all, { kind: "missing" }, "", "title"))).toEqual([
      "G",
    ]);
    expect(titles(booksFor(all, { kind: "duplicates" }, "", "title"))).toEqual([
      "T",
    ]);
  });

  it("gives each book a stable cover tone", () => {
    const h = "d43e595bc343230278262018d2f198cf";
    expect(coverTone(h)).toBe(coverTone(h));
    expect(COVER_TONES).toContain(coverTone("zz"));
  });
});
