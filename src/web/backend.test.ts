import { describe, expect, it } from "vitest";
import { newBookmark, removed } from "../reader/marks/marks";
import {
  KEPT_BOOKS,
  NotOnWeb,
  WebBackend,
  formatOf,
  type BookStore,
  type KeyValue,
} from "./backend";
import { dismissNotice, noticeDismissed } from "./notice";

function memoryKv(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function memoryBooks(): BookStore & { map: Map<string, ArrayBuffer> } {
  const map = new Map<string, ArrayBuffer>();
  return {
    map,
    get: (h) => Promise.resolve(map.get(h)),
    put: (h, b) => Promise.resolve(void map.set(h, b)),
    delete: (h) => Promise.resolve(void map.delete(h)),
  };
}

const file = (name: string, text: string) => new File([text], name);
const locator = (fraction: number) => ({ fraction, cfi: "epubcfi(/6/2)" });

function setup() {
  const kv = memoryKv();
  const books = memoryBooks();
  let t = 1000;
  const backend = new WebBackend(kv, books, () => t++);
  return { kv, books, backend };
}

describe("formatOf", () => {
  it("knows the book formats, in any case", () => {
    expect(formatOf("a.EPUB")).toBe("epub");
    expect(formatOf("b.pdf")).toBe("pdf");
    expect(formatOf("c.cbz")).toBe("cbz");
    expect(formatOf("d.mobi")).toBe("mobi");
    expect(formatOf("e.AZW3")).toBe("azw3");
    expect(formatOf("f.fb2")).toBe("fb2");
    expect(formatOf("g.kfx")).toBeNull();
  });
});

describe("WebBackend", () => {
  it("keeps a book's bookmarks until the book is forgotten", async () => {
    const { backend, kv } = setup();
    const { hash } = await backend.addFile(file("a.epub", "aaa"));
    const place = { kind: "page" as const, index: 3, total: 9, fraction: 0.3 };
    const a = newBookmark(hash, place, null, "a", 1);
    const b = newBookmark(hash, place, null, "b", 2);
    await backend.invoke("save_marks", { marks: [a, b] });
    await backend.invoke("save_marks", { marks: [removed(a, 5)] });
    expect(await backend.invoke("book_marks", { hash })).toEqual([b]);
    expect(await backend.invoke("book_marks", { hash: "other" })).toEqual([]);
    await backend.remove(hash);
    expect(kv.map.has(`readmax.web.marks.${hash}`)).toBe(false);
  });

  it("keeps an opened file and reads its bytes back", async () => {
    const { backend } = setup();
    const entry = await backend.addFile(file("book.epub", "hello"));
    expect(entry.format).toBe("epub");
    expect(entry.fileName).toBe("book.epub");
    const bytes = (await backend.invoke("read_book", {
      hash: entry.hash,
    })) as ArrayBuffer;
    expect(new TextDecoder().decode(bytes)).toBe("hello");
    expect(await backend.invoke("recent_books", { limit: 20 })).toEqual([
      entry,
    ]);
  });

  it("gives the same file the same id, and moves it to the front", async () => {
    const { backend } = setup();
    const a = await backend.addFile(file("a.epub", "aaa"));
    await backend.addFile(file("b.epub", "bbb"));
    const again = await backend.addFile(file("renamed.epub", "aaa"));
    expect(again.hash).toBe(a.hash);
    expect(backend.recent().map((b) => b.fileName)).toEqual([
      "a.epub",
      "b.epub",
    ]);
  });

  it("refuses files that are not books", async () => {
    const { backend } = setup();
    await expect(backend.addFile(file("notes.txt", "x"))).rejects.toThrow(
      /EPUB, PDF, CBZ, MOBI, AZW3 and FB2/,
    );
  });

  it("saves the place and sets the progress", async () => {
    const { backend } = setup();
    const { hash } = await backend.addFile(file("a.epub", "aaa"));
    expect(await backend.invoke("get_position", { hash })).toBeNull();
    await backend.invoke("save_position", { hash, locator: locator(0.4) });
    expect(await backend.invoke("get_position", { hash })).toMatchObject({
      locator: locator(0.4),
      device: null,
    });
    expect(backend.recent()[0].progress).toBe(0.4);
  });

  it("keeps the place across a new backend on the same storage", async () => {
    const { kv, books, backend } = setup();
    const { hash } = await backend.addFile(file("a.epub", "aaa"));
    await backend.invoke("save_position", { hash, locator: locator(0.7) });
    const reloaded = new WebBackend(kv, books);
    expect(await reloaded.invoke("get_position", { hash })).toMatchObject({
      locator: locator(0.7),
    });
  });

  it(`keeps only the newest ${KEPT_BOOKS} books, with their places`, async () => {
    const { kv, books, backend } = setup();
    const first = await backend.addFile(file("0.epub", "book 0"));
    await backend.invoke("save_position", {
      hash: first.hash,
      locator: locator(0.1),
    });
    for (let i = 1; i <= KEPT_BOOKS; i++)
      await backend.addFile(file(`${i}.epub`, `book ${i}`));
    expect(backend.recent()).toHaveLength(KEPT_BOOKS);
    expect(books.map.has(first.hash)).toBe(false);
    expect([...kv.map.keys()].some((k) => k.endsWith(first.hash))).toBe(false);
  });

  it("forgets a removed book", async () => {
    const { books, backend } = setup();
    const { hash } = await backend.addFile(file("a.epub", "aaa"));
    await backend.remove(hash);
    expect(backend.recent()).toEqual([]);
    expect(books.map.size).toBe(0);
    await expect(backend.invoke("read_book", { hash })).rejects.toThrow(
      /no longer kept/,
    );
  });

  it("stores a rename", async () => {
    const { backend } = setup();
    const { hash } = await backend.addFile(file("a.epub", "aaa"));
    await backend.invoke("set_book_meta", {
      hash,
      title: "Mine",
      author: "Me",
    });
    expect(backend.recent()[0]).toMatchObject({
      customTitle: "Mine",
      author: "Me",
    });
  });

  it("answers the reader's quiet calls", async () => {
    const { backend } = setup();
    expect(await backend.invoke("list_fonts")).toEqual([]);
    expect(await backend.invoke("get_app_settings")).toEqual({
      closeToTray: false,
    });
  });

  it("fails clearly for app-only commands", async () => {
    const { backend } = setup();
    for (const cmd of ["define_word", "pick_library_folder", "share_status"])
      await expect(backend.invoke(cmd)).rejects.toBeInstanceOf(NotOnWeb);
    await expect(backend.invoke("account_sign_in")).rejects.toThrow(
      /needs the Readmax app/,
    );
  });
});

describe("app notice", () => {
  it("shows until dismissed, then stays dismissed", () => {
    const kv = memoryKv();
    expect(noticeDismissed(kv)).toBe(false);
    dismissNotice(kv);
    expect(noticeDismissed(kv)).toBe(true);
  });
});
