import { describe, expect, it } from "vitest";
import type { Locator } from "../engine/locator";
import {
  bookOrder,
  isOnPage,
  mergeMarks,
  newBookmark,
  parseMarks,
  removed,
  restored,
  rowText,
  type Mark,
} from "./marks";

const cfi = (value: string, fraction = 0.1): Locator => ({
  kind: "cfi",
  cfi: value,
  fraction,
  snippet: null,
});
const page = (index: number): Locator => ({
  kind: "page",
  index,
  total: 100,
  fraction: index / 100,
});
const mark = (locator: Locator, patch: Partial<Mark> = {}): Mark => ({
  ...newBookmark("book", locator, "Chapter 4", "Some text", 10),
  ...patch,
});

// The second chapter's first paragraph: characters 100 to 300 are visible.
const PAGE = "epubcfi(/6/4!/4/2,/1:100,/1:300)";

describe("isOnPage", () => {
  const on = (spot: string) => isOnPage(mark(cfi(spot)), cfi(PAGE));

  it("finds a mark set on this very page", () => {
    expect(on(PAGE)).toBe(true);
  });

  it("finds a mark that starts within the page, set on a smaller screen", () => {
    expect(on("epubcfi(/6/4!/4/2,/1:250,/1:320)")).toBe(true);
  });

  it("leaves a mark that starts before or after the page", () => {
    expect(on("epubcfi(/6/4!/4/2,/1:50,/1:200)")).toBe(false);
    expect(on("epubcfi(/6/4!/4/2,/1:301,/1:400)")).toBe(false);
    expect(on("epubcfi(/6/6!/4/2,/1:100,/1:300)")).toBe(false);
  });

  it("gives a mark at a page's end to the next page only", () => {
    expect(on("epubcfi(/6/4!/4/2,/1:300,/1:400)")).toBe(false);
  });

  it("finds a mark on a page without a text range, like a picture", () => {
    const picture = cfi("epubcfi(/6/8)");
    expect(isOnPage(mark(picture), picture)).toBe(true);
  });

  it("compares fixed pages by number, both pages of a spread included", () => {
    expect(isOnPage(mark(page(5)), page(5))).toBe(true);
    expect(isOnPage(mark(page(5)), page(4))).toBe(false);
    expect(isOnPage(mark(page(5)), page(4), [4, 5])).toBe(true);
  });
});

describe("bookOrder", () => {
  it("sorts by the place in the book, not by when it was made", () => {
    const a = mark(cfi("epubcfi(/6/4!/4/2,/1:5,/1:9)"), { createdAt: 9 });
    const b = mark(cfi("epubcfi(/6/4!/4/10,/1:0,/1:9)"), { createdAt: 1 });
    const c = mark(cfi("epubcfi(/6/12!/4/2,/1:0,/1:9)"), { createdAt: 5 });
    expect([c, b, a].sort(bookOrder)).toEqual([a, b, c]);
    const [p2, p10] = [mark(page(2)), mark(page(10))];
    expect([p10, p2].sort(bookOrder)).toEqual([p2, p10]);
  });
});

describe("removing and Undo", () => {
  it("keeps a marker without the text, and brings the mark back newer", () => {
    const m = mark(page(3));
    const gone = removed(m, 20);
    expect(gone).toMatchObject({ id: m.id, deleted: true, updatedAt: 20 });
    expect([gone.locator, gone.chapter, gone.text]).toEqual([null, null, null]);
    // The clock may not have moved on between the two.
    expect(restored(m, gone, 20)).toEqual({ ...m, updatedAt: 21 });
  });

  it("dates a removal after the mark, even when the clock went back", () => {
    expect(removed(mark(page(3), { updatedAt: 50 }), 20).updatedAt).toBe(51);
  });
});

describe("mergeMarks", () => {
  it("keeps every mark, the newest copy of each, and the first on a tie", () => {
    const a = mark(page(1), { id: "a" });
    const b = mark(page(2), { id: "b" });
    const goneA = removed(a, 30);
    expect(mergeMarks([a], [b, goneA])).toEqual([goneA, b]);
    expect(mergeMarks([goneA], [a])).toEqual([goneA]);
    expect(mergeMarks([{ ...a, text: "mine" }], [a])[0].text).toBe("mine");
  });
});

describe("parseMarks", () => {
  it("skips kinds and entries this version cannot read", () => {
    const good = mark(cfi(PAGE));
    const gone = removed(good, 20);
    expect(
      parseMarks([
        good,
        gone,
        { ...good, kind: "highlight" },
        { ...good, locator: null },
        { ...good, locator: { kind: "cfi", cfi: "nonsense", fraction: 0 } },
        { ...good, locator: { kind: "page", index: "3" } },
        { ...good, updatedAt: "now" },
        null,
      ]),
    ).toEqual([good, gone]);
    expect(parseMarks("x")).toEqual([]);
  });
});

describe("rowText", () => {
  it("shows the chapter, how far in, and the first words", () => {
    expect(rowText(mark(cfi(PAGE, 0.344)))).toEqual({
      title: "Chapter 4",
      text: "Some text",
      percent: "34%",
    });
  });

  it("names the page where a PDF or comic page has no text", () => {
    const bare = { chapter: null, text: null };
    expect(rowText(mark(page(11), bare))).toMatchObject({
      title: "Page 12",
      text: null,
    });
    expect(rowText(mark(page(11), { text: null }))).toMatchObject({
      title: "Chapter 4",
      text: "Page 12",
    });
  });

  it("still has a name with neither chapter nor text", () => {
    const row = rowText(mark(cfi(PAGE), { chapter: null, text: null }));
    expect(row.title).toBe("Bookmark");
  });
});
