import { describe, expect, it } from "vitest";
import {
  backSteps,
  booksFor,
  coverTone,
  COVER_TONES,
  DEFAULT_SORT,
  displayTitle,
  matches,
  placeBook,
} from "./query";
import { book, titles } from "./testing";

describe("library query", () => {
  it("falls back to the file name for the title", () => {
    expect(displayTitle(book({ fileName: "Saga 01.cbz" }))).toBe("Saga 01");
    expect(displayTitle(book({ title: "Dune" }))).toBe("Dune");
  });

  it("shows a renamed book by its new title, and finds it by both", () => {
    const b = book({ title: "Dune", customTitle: "Dune (my copy)" });
    expect(displayTitle(b)).toBe("Dune (my copy)");
    expect(matches(b, "copy")).toBe(true);
    // The book's own title still finds it.
    expect(matches(book({ title: "Dune", customTitle: "Zz" }), "dune")).toBe(
      true,
    );
    const bs = [
      book({ title: "Aaa", customTitle: "Zed" }),
      book({ title: "Bee" }),
    ];
    expect(titles(booksFor(bs, "", "title"))).toEqual(["Bee", "Zed"]);
  });

  it("sorts titles naturally and ignores leading articles", () => {
    const bs = [
      book({ title: "Vol 10" }),
      book({ title: "The Hobbit" }),
      book({ title: "Vol 2" }),
      book({ title: "a Game of Thrones" }),
    ];
    expect(titles(booksFor(bs, "", "title"))).toEqual([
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

  it("puts recently read books first when that sort is selected", () => {
    const old = book({ title: "Old", lastOpened: 5 });
    const now = book({ title: "Now", lastOpened: 9 });
    const b = book({ title: "B" });
    const a = book({ title: "A" });
    expect(titles(booksFor([b, old, a, now], "", "opened"))).toEqual([
      "Now",
      "Old",
      "A",
      "B",
    ]);
  });

  it("defaults to manual order and keeps the dragged order when another book is added", () => {
    expect(DEFAULT_SORT).toBe("manual");
    const a = book({ title: "A", addedAt: 3 });
    const b = book({ title: "B", addedAt: 2 });
    const c = book({ title: "C", addedAt: 1 });
    const next = book({ title: "New", addedAt: 4 });
    const order = [a.hash, b.hash, c.hash];
    expect(placeBook(order, a.hash, c.hash, true)).toEqual([
      b.hash,
      c.hash,
      a.hash,
    ]);
    const moved = placeBook(order, c.hash, a.hash, false);
    expect(titles(booksFor([next, a, b, c], "", DEFAULT_SORT, moved))).toEqual([
      "C",
      "A",
      "B",
      "New",
    ]);
    expect(titles(booksFor([a, b, c], "", "title", moved))).toEqual([
      "A",
      "B",
      "C",
    ]);
    expect(placeBook(order, b.hash, a.hash, true)).toBe(order);
  });

  it("gives each book a stable cover tone", () => {
    const h = "d43e595bc343230278262018d2f198cf";
    expect(coverTone(h)).toBe(coverTone(h));
    expect(COVER_TONES).toContain(coverTone("zz"));
  });
});

describe("backSteps", () => {
  it("counts the presses of Back to All books", () => {
    expect(backSteps({ kind: "all" }, "")).toBe(0);
    expect(backSteps({ kind: "all" }, "emma")).toBe(1);
    expect(backSteps({ kind: "favourites" }, "")).toBe(1);
    expect(backSteps({ kind: "group", path: "A/B" }, "")).toBe(2);
    expect(backSteps({ kind: "group", path: "A/B", place: "p" }, "x")).toBe(4);
    expect(backSteps({ kind: "tiers" }, "")).toBe(1);
    expect(backSteps({ kind: "tiers", list: "l1" }, "")).toBe(2);
    expect(backSteps({ kind: "settings" }, "")).toBe(1);
    expect(backSteps({ kind: "settings", category: "about" }, "")).toBe(2);
    expect(backSteps({ kind: "settings", category: "account" }, "")).toBe(1);
  });
});
