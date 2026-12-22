import { describe, expect, it } from "vitest";
import {
  addedText,
  formatDate,
  formatSize,
  locationName,
  matches,
  outcomeText,
  rowLine,
  sortItems,
  typeOf,
  type FileItem,
} from "./model";

const item = (over: Partial<FileItem>): FileItem => ({
  id: over.name ?? "x",
  name: "x",
  isDir: false,
  size: 0,
  mtime: 0,
  hash: null,
  ...over,
});

const names = (items: FileItem[]) => items.map((i) => i.name);

describe("sortItems", () => {
  const items = [
    item({ name: "b.pdf", size: 10, mtime: 3, hash: "b" }),
    item({ name: "Zeta", isDir: true, mtime: 9 }),
    item({ name: "a10.epub", size: 30, mtime: 1, hash: "a10" }),
    item({ name: "a9.epub", size: 20, mtime: 2, hash: "a9" }),
    item({ name: "alpha", isDir: true, mtime: 1 }),
    item({ name: "notes.txt", size: 5, mtime: 4 }),
  ];
  const progress = (hash: string) =>
    ({ b: 0.5, a9: 0.1, a10: null })[hash] ?? null;

  it("puts folders first and sorts names as people count", () => {
    expect(
      names(sortItems(items, { key: "name", desc: false }, progress)),
    ).toEqual(["alpha", "Zeta", "a9.epub", "a10.epub", "b.pdf", "notes.txt"]);
  });

  it("sorts by size, date, type and read, folders still first", () => {
    expect(
      names(sortItems(items, { key: "size", desc: true }, progress)),
    ).toEqual(["alpha", "Zeta", "a10.epub", "a9.epub", "b.pdf", "notes.txt"]);
    expect(
      names(sortItems(items, { key: "modified", desc: true }, progress)),
    ).toEqual(["Zeta", "alpha", "notes.txt", "b.pdf", "a9.epub", "a10.epub"]);
    expect(
      names(sortItems(items, { key: "type", desc: false }, progress)),
    ).toEqual(["alpha", "Zeta", "a9.epub", "a10.epub", "b.pdf", "notes.txt"]);
    // Unread and other files go last, whichever way.
    expect(
      names(sortItems(items, { key: "read", desc: true }, progress)),
    ).toEqual(["alpha", "Zeta", "b.pdf", "a9.epub", "a10.epub", "notes.txt"]);
  });
});

describe("row text", () => {
  it("names the type", () => {
    expect(typeOf(item({ name: "Dune.epub" }))).toBe("EPUB");
    expect(typeOf(item({ name: "Comics", isDir: true }))).toBe("Folder");
    expect(typeOf(item({ name: "README" }))).toBe("File");
  });

  it("formats sizes and dates", () => {
    expect(formatSize(512)).toBe("512 B");
    expect(formatSize(1536)).toBe("1.5 KB");
    expect(formatSize(1258291)).toBe("1.2 MB");
    expect(formatSize(25 * 1024 * 1024)).toBe("25 MB");
    expect(formatSize(1.1 * 1024 ** 3)).toBe("1.1 GB");
    expect(formatDate(Date.UTC(2026, 11, 10, 12))).toBe("10 Dec 2026");
    expect(formatDate(0)).toBe("");
  });

  it("puts a phone row's details on one line", () => {
    const book = item({
      name: "Dune.epub",
      size: 1258291,
      mtime: Date.UTC(2026, 11, 10, 12),
      hash: "h",
    });
    expect(rowLine(book, 0.34)).toBe("EPUB, 1.2 MB, 10 Dec 2026, 34% read");
    expect(rowLine(book, null)).toBe("EPUB, 1.2 MB, 10 Dec 2026");
    expect(rowLine(item({ name: "Sub", isDir: true }), null)).toBe("Folder");
  });
});

describe("search", () => {
  it("matches every word of the name, ignoring case", () => {
    expect(matches("Frank Herbert - Dune.epub", "dune herbert")).toBe(true);
    expect(matches("Dune.epub", "emma")).toBe(false);
    expect(matches("anything", "  ")).toBe(true);
  });
});

describe("locations", () => {
  it("names a folder by its last part, Android trees too", () => {
    expect(locationName("C:\\Users\\me\\Documents\\Readmax")).toBe("Readmax");
    expect(
      locationName(
        "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FReadmax",
      ),
    ).toBe("Readmax");
    expect(locationName("D:\\")).toBe("D:");
  });
});

describe("messages", () => {
  it("says what a change did and what it left alone", () => {
    expect(outcomeText("Moved", { done: 2, skipped: [], gone: [] })).toEqual({
      notice: "Moved 2 items.",
      error: null,
    });
    expect(
      outcomeText("Deleted", {
        done: 1,
        skipped: ["Dune.epub is already in that folder."],
        gone: ["h"],
      }),
    ).toEqual({
      notice: "Deleted 1 item.",
      error: "Dune.epub is already in that folder.",
    });
    expect(outcomeText("Moved", { done: 0, skipped: [], gone: [] })).toEqual({
      notice: null,
      error: null,
    });
  });

  it("says what adding files did", () => {
    expect(
      addedText({ added: ["Dune.epub"], already: [], skipped: [] }, "Fantasy"),
    ).toEqual({ notice: "Added Dune.epub to Fantasy.", error: null });
    expect(
      addedText(
        {
          added: ["a.epub", "b.epub"],
          already: [
            { name: "Emma.epub", path: "C:\\Books\\Emma.epub", hash: "e" },
          ],
          skipped: ["notes.txt is not a book Readmax opens."],
        },
        "Readmax",
      ),
    ).toEqual({
      notice:
        "Added 2 books to Readmax. Emma.epub is already in your library, at C:\\Books\\Emma.epub.",
      error: "notes.txt is not a book Readmax opens.",
    });
  });
});
