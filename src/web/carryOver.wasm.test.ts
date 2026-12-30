// The five books the web version kept before it had a library.
import { readFileSync } from "node:fs";
import { initSync, Library } from "readmax-core";
import { beforeAll, expect, it } from "vitest";
import type { BookEntry, Position } from "../library/books";
import { book } from "../library/testing";
import { newBookmark } from "../reader/marks/marks";
import type { Pick } from "./core";
import { moveIn, type OldBooks } from "./carryOver";
import { memoryFiles } from "./files";
import { LibraryService } from "./service";

beforeAll(() =>
  initSync({ module: readFileSync("src/web/pkg/readmax_web_bg.wasm") }),
);

const pick: Pick = async (file, name, mtime) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    name,
    size: bytes.length,
    mtime,
    read: (start, end) => bytes.slice(start, end),
  };
};

const OLD = "a".repeat(32);
const locator = {
  kind: "cfi",
  cfi: "/6/2",
  fraction: 0.25,
  snippet: null,
} as const;

function setup() {
  const files = memoryFiles();
  let now = 9000;
  const service = new LibraryService(
    Library.open_in_memory(now),
    files,
    pick,
    () => now++,
  );
  const ask = <T>(command: string, args?: Record<string, unknown>) =>
    service.answer(command, args) as Promise<T>;

  const kv = new Map<string, string>();
  const bytes = new Map<string, ArrayBuffer>();
  const old: OldBooks = {
    kv: {
      getItem: (k) => kv.get(k) ?? null,
      setItem: (k, v) => void kv.set(k, v),
      removeItem: (k) => void kv.delete(k),
    },
    bytes: (h) => Promise.resolve(bytes.get(h)),
    drop: (h) => Promise.resolve(void bytes.delete(h)),
  };
  const text = "<FictionBook><body><p>Text</p></body></FictionBook>";
  bytes.set(OLD, new TextEncoder().encode(text).buffer);
  kv.set(
    "readmax.web.recent",
    JSON.stringify([
      book({
        hash: OLD,
        fileName: "emma.fb2",
        customTitle: "Emma",
        author: "Jane Austen",
        addedAt: 100,
        lastOpened: 200,
      }),
    ]),
  );
  kv.set(
    `readmax.web.position.${OLD}`,
    JSON.stringify({ locator, updatedAt: 300, device: null }),
  );
  kv.set(
    `readmax.web.marks.${OLD}`,
    JSON.stringify([newBookmark(OLD, locator, "One", "It was", 250)]),
  );
  return { ask, old, kv, bytes, files };
}

it("moves books in with their titles, places, times and bookmarks", async () => {
  const { ask, old, kv, bytes } = setup();
  expect(await moveIn(ask, old)).toBeNull();
  const [b] = await ask<BookEntry[]>("library_books");
  expect(b).toMatchObject({
    title: "Emma",
    customTitle: null,
    author: "Jane Austen",
    addedAt: 100,
    lastOpened: 200,
    progress: 0.25,
  });
  expect(b.hash).not.toBe(OLD);
  expect(await ask<Position>("get_position", { hash: b.hash })).toMatchObject({
    locator,
    updatedAt: 300,
  });
  expect(await ask("book_marks", { hash: b.hash })).toMatchObject([
    { hash: b.hash, chapter: "One", createdAt: 250 },
  ]);
  expect(bytes.size).toBe(0);
  expect([...kv.keys()]).toEqual([]);
});

it("starts again after a stop, without a second copy or an older place", async () => {
  const { ask, old, bytes } = setup();
  const { drop } = old;
  old.drop = () => Promise.reject(new Error("the tab was closed"));
  await moveIn(ask, old);
  const [{ hash }] = await ask<BookEntry[]>("library_books");
  const newer = { ...locator, fraction: 0.9 };
  await ask("save_position", { hash, locator: newer });

  old.drop = drop;
  expect(await moveIn(ask, old)).toBeNull();
  const books = await ask<BookEntry[]>("library_books");
  expect(books).toHaveLength(1);
  expect(books[0].progress).toBe(0.9);
  expect(await ask("book_marks", { hash })).toHaveLength(1);
  expect(bytes.size).toBe(0);
});

it("keeps a book it could not move, and says so", async () => {
  const { ask, old, bytes, files } = setup();
  files.write = () => Promise.reject(new Error("There is no room"));
  expect(await moveIn(ask, old)).toMatch(/Emma.*There is no room/);
  expect(bytes.size).toBe(1);
  expect(old.kv.getItem("readmax.web.recent")).toContain(OLD);
});

it("has nothing to do for a new reader", async () => {
  const { ask, old, kv } = setup();
  kv.clear();
  expect(await moveIn(ask, old)).toBeNull();
});

it("leaves the books where they are when this window keeps nothing", async () => {
  const { ask, old, bytes } = setup();
  expect(await moveIn(ask, old, "memory")).toMatch(/keeps nothing/);
  expect(await ask("library_books")).toHaveLength(1);
  expect(bytes.size).toBe(1);
  expect(old.kv.getItem("readmax.web.recent")).toContain(OLD);
  expect(old.kv.getItem(`readmax.web.position.${OLD}`)).not.toBeNull();
});

/** The id reads 1 KB at 1, 4 and 16 KB: byte 3000 is in none of them. */
const twin = (c: string) =>
  `<FictionBook><body><p>Text</p></body></FictionBook>${" ".repeat(2900)}${c}${" ".repeat(5000)}`;

it("keeps a different book that has the id of one in the library", async () => {
  const { ask, old, bytes } = setup();
  await ask("add_books", { files: [new File([twin("a")], "a.fb2")] });
  bytes.set(OLD, new TextEncoder().encode(twin("b")).buffer);
  expect(await moveIn(ask, old)).toMatch(/Emma.*cannot tell it from "a\.fb2"/);
  expect(bytes.size).toBe(1);
  const [{ hash }] = await ask<BookEntry[]>("library_books");
  expect(await ask("book_marks", { hash })).toEqual([]);
});

it("gives a book back the file that the library lost", async () => {
  const { ask, old, bytes, files } = setup();
  const file = new File([bytes.get(OLD)!.slice(0)], "a.fb2");
  await ask("add_books", { files: [file] });
  const [{ hash }] = await ask<BookEntry[]>("library_books");
  await files.remove("books", hash);
  expect(await moveIn(ask, old)).toBeNull();
  expect(await files.names("books")).toEqual([hash]);
});

it("keeps the title when it was stopped just after the book went in", async () => {
  const { ask, old } = setup();
  let stopped = false;
  const stopping = <T>(command: string, args?: Record<string, unknown>) => {
    if (stopped) return ask<T>(command, args);
    stopped = true;
    const { file } = (args as { book: { file: File } }).book;
    return ask("add_books", { files: [file] }).then(() => {
      throw new Error("the tab was closed");
    });
  };
  await moveIn(stopping, old);
  await moveIn(stopping, old);
  expect((await ask<BookEntry[]>("library_books"))[0]).toMatchObject({
    title: "Emma",
    author: "Jane Austen",
    lastOpened: 200,
  });
});
