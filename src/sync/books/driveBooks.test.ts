// The user moved the Readmax folder into another Drive folder (2026-12-21).
// A PC that signed in later looked only at the top of My Drive, found
// nothing and made a second folder, so the two devices never met.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listBooks, readmaxFolders } from "./driveBooks";

const FOLDER = "application/vnd.google-apps.folder";

interface Item {
  id: string;
  name: string;
  mimeType?: string;
  parent: string;
  createdTime: string;
  trashed?: boolean;
  /** False when only a folder above it was trashed. */
  explicitlyTrashed?: boolean;
  appProperties?: { hash: string };
}

let items: Item[] = [];
/** Folders Drive's search does not show yet. */
let lagging: string[] = [];
let calls: string[] = [];
/** Drive's answer for a file it does not show. */
let hidden = { status: 404, reason: "notFound" };
const saved = new Map<string, string>();
const storage = {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => void saved.set(k, v),
};
const folder = (id: string, day: number, patch: Partial<Item> = {}): Item => ({
  id,
  name: "Readmax",
  mimeType: FOLDER,
  parent: "root",
  createdTime: `2026-12-${day}T00:00:00Z`,
  ...patch,
});
const file = (id: string, parent: string, patch: Partial<Item> = {}): Item => ({
  id,
  name: `${id}.epub`,
  parent,
  createdTime: "2026-12-20T00:00:00Z",
  appProperties: { hash: `hash-${id}` },
  ...patch,
});

/** Drive's file calls, for the queries driveBooks.ts sends. */
function drive(url: string, init: RequestInit = {}): Response {
  const u = new URL(url);
  const method = init.method ?? "GET";
  calls.push(method);
  const id = /\/files\/([^/]+)$/.exec(u.pathname)?.[1];
  if (method === "POST") {
    items.push(folder("made", 22));
    return Response.json({ id: "made" });
  }
  if (method !== "GET") throw new Error(`unexpected ${method}`);
  if (id) {
    const found = items.find((i) => i.id === id);
    return found
      ? Response.json({ trashed: false, ...found })
      : Response.json(
          { error: { message: "no", errors: [{ reason: hidden.reason }] } },
          { status: hidden.status },
        );
  }
  const q = u.searchParams.get("q") ?? "";
  const test = (part: string): ((i: Item) => boolean) => {
    if (part === `mimeType = '${FOLDER}'`)
      return (i) => i.mimeType === FOLDER && !lagging.includes(i.id);
    if (part === `mimeType != '${FOLDER}'`) return (i) => i.mimeType !== FOLDER;
    if (part === "trashed = false") return (i) => !i.trashed;
    const within = /^'([^']+)' in parents$/.exec(part);
    if (within) return (i) => i.parent === within[1];
    throw new Error(`the fake Drive does not know: ${part}`);
  };
  const tests = q.split(" and ").map(test);
  return Response.json({
    files: items
      .filter((i) => tests.every((t) => t(i)))
      .map(({ parent, ...i }) => ({ ...i, parents: [parent] })),
  });
}

beforeEach(() => {
  items = [];
  lagging = [];
  calls = [];
  hidden = { status: 404, reason: "notFound" };
  saved.clear();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    drive(url, init),
  );
});
afterEach(() => vi.unstubAllGlobals());

const find = (allowCreate = true) => readmaxFolders("t", allowCreate, storage);

describe("the Readmax folder in Drive", () => {
  it("finds a folder the user moved or renamed, and makes no second one", async () => {
    items = [folder("a", 16, { parent: "applications", name: "My books" })];
    expect(await find()).toEqual(["a"]);
    expect(calls).not.toContain("POST");
  });

  it("puts the oldest of several first, whichever one a device used", async () => {
    items = [folder("newer", 22), folder("older", 16, { parent: "apps" })];
    expect(await find()).toEqual(["older", "newer"]);
    saved.set("readmax.books.folder", "newer");
    expect(await find()).toEqual(["older", "newer"]);
    expect(saved.get("readmax.books.folder")).toBe("older");
  });

  it("leaves out a trashed folder, even the oldest or the one in use", async () => {
    items = [folder("old", 16, { trashed: true }), folder("b", 22)];
    saved.set("readmax.books.folder", "old");
    expect(await find()).toEqual(["b"]);
  });

  it("makes a folder only when there is none, and only if allowed", async () => {
    expect(await find(false)).toEqual([]);
    expect(await find()).toEqual(["made"]);
    expect(calls.filter((c) => c === "POST")).toHaveLength(1);
  });

  it("does not make another while Drive's search still misses a new one", async () => {
    await find();
    lagging = ["made"];
    expect(await find()).toEqual(["made"]);
    expect(calls.filter((c) => c === "POST")).toHaveLength(1);
  });

  it("forgets a folder that is gone for good", async () => {
    saved.set("readmax.books.folder", "gone");
    items = [folder("b", 22)];
    expect(await find()).toEqual(["b"]);
  });

  it("makes a new folder when Google took away access to the old one", async () => {
    saved.set("readmax.books.folder", "hidden");
    hidden = { status: 403, reason: "appNotAuthorizedToFile" };
    expect(await find()).toEqual(["made"]);
  });

  it("makes no folder on another refusal, such as too many calls", async () => {
    saved.set("readmax.books.folder", "a");
    hidden = { status: 403, reason: "userRateLimitExceeded" };
    await expect(find()).rejects.toThrow();
    expect(calls).not.toContain("POST");
  });

  it("lists the copies in every folder, and says which one each is in", async () => {
    items = [
      folder("a", 16, { parent: "apps" }),
      folder("b", 22),
      file("1", "a"),
      file("2", "b", { trashed: true, explicitlyTrashed: true }),
    ];
    const books = await listBooks("t", ["a", "b"]);
    expect(books.map((b) => [b.id, b.folder, b.trashed])).toEqual([
      ["1", "a", false],
      ["2", "b", true],
    ]);
  });

  // It used to look missing, so it uploaded again and left two copies.
  it("finds a copy the user moved out, and marks it as outside", async () => {
    items = [folder("a", 16), file("1", "a"), file("2", "novels")];
    const books = await listBooks("t", ["a"]);
    expect(books.map((b) => [b.id, b.folder])).toEqual([
      ["1", "a"],
      ["2", null],
    ]);
  });

  it("finds the copies when no Readmax folder is left", async () => {
    items = [file("1", "novels")];
    expect(await listBooks("t", [])).toHaveLength(1);
  });

  it("lists nothing Readmax did not mark as a book", async () => {
    items = [file("1", "a", { appProperties: undefined })];
    expect(await listBooks("t", ["a"])).toEqual([]);
  });

  // The user trashed a folder, not each book in it: missing, not deleted.
  it("leaves out a copy that went to the trash with another folder", async () => {
    items = [
      file("1", "a"),
      file("2", "old", { trashed: true, explicitlyTrashed: false }),
    ];
    const books = await listBooks("t", ["a"]);
    expect(books.map((b) => b.id)).toEqual(["1"]);
  });

  it("refuses a listing from a folder trashed a moment ago", async () => {
    // Its files read as trashed, which would delete every book here.
    items = [file("1", "a", { trashed: true, explicitlyTrashed: false })];
    await expect(listBooks("t", ["a"])).rejects.toThrow(/trash/);
  });
});
