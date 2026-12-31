import { describe, expect, it } from "vitest";
import { book } from "../library/testing";
import { addedText, boardOf, moveTarget, type TierBook } from "./tiers";

const list = {
  id: "l1",
  name: "Fantasy",
  rows: [
    { id: 1, name: "S", colour: 1 },
    { id: 2, name: "A", colour: 2 },
  ],
};
const entry = (hash: string, row: number | null, more = {}): TierBook => ({
  list: "l1",
  hash,
  row,
  spot: 0,
  title: `Noted ${hash}`,
  author: "Noted author",
  ...more,
});

describe("boardOf", () => {
  const dune = book({ hash: "aa", title: "Dune", author: "Herbert" });

  it("puts books in their rows, and keeps empty rows", () => {
    const board = boardOf(
      list,
      [entry("aa", 2), entry("bb", null), entry("cc", 2, { list: "other" })],
      [dune],
    );
    expect(board.rows.map((r) => [r.name, r.books.map((b) => b.hash)])).toEqual(
      [
        ["S", []],
        ["A", ["aa"]],
      ],
    );
    expect(board.unranked.map((b) => b.hash)).toEqual(["bb"]);
  });

  it("shows the live title here, and the noted one once a book has left", () => {
    const { unranked } = boardOf(
      list,
      [entry("aa", null), entry("bb", null)],
      [dune],
    );
    expect(unranked.map((b) => [b.title, b.author, b.entry])).toEqual([
      ["Dune", "Herbert", dune],
      ["Noted bb", "Noted author", null],
    ]);
  });

  it("shows a book in a row it does not know as not ranked", () => {
    const board = boardOf(list, [entry("aa", 9), entry("bb", null)], []);
    expect(board.unranked.map((b) => b.hash)).toEqual(["bb", "aa"]);
  });
});

describe("moveTarget", () => {
  const row = ["a", "b", "c"].map((hash) => ({ hash }));

  it("names the book to stand in front of", () => {
    expect(moveTarget(row, "b", -1)).toBe("a");
    expect(moveTarget(row, "a", 1)).toBe("c");
    // Null: the end of the row.
    expect(moveTarget(row, "b", 1)).toBeNull();
  });

  it("has none at the ends", () => {
    expect(moveTarget(row, "a", -1)).toBeUndefined();
    expect(moveTarget(row, "c", 1)).toBeUndefined();
  });
});

it("says how many books were added", () => {
  expect(addedText(2, 2, "Fantasy")).toBe("Added 2 books to Fantasy.");
  expect(addedText(1, 1, "Fantasy")).toBe("Added 1 book to Fantasy.");
  expect(addedText(1, 3, "Fantasy")).toBe(
    "Added 1 book to Fantasy. 2 were there already.",
  );
  expect(addedText(2, 3, "Fantasy")).toBe(
    "Added 2 books to Fantasy. 1 was there already.",
  );
  expect(addedText(0, 1, "Fantasy")).toBe("Already in Fantasy.");
});
