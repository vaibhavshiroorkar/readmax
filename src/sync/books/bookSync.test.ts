// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DriveBook, LocalBook } from "./plan";
import type { DriveFile } from "../drive";
import { buildLibraryFile } from "./libraryFile";

const network = vi.hoisted(() => ({
  files: new Map<string, DriveFile & { body: string }>(),
  books: [] as DriveBook[],
  local: [] as LocalBook[],
  moves: [] as string[],
  ensureFolder: vi.fn(async () => "folder"),
  trash: vi.fn(),
}));

vi.mock("../../account/google", () => ({ accessToken: async () => "token" }));
vi.mock("../drive", async (original) => ({
  ...(await original<typeof import("../drive")>()),
  listAll: async () => [...network.files.values()],
  download: async (_token: string, id: string) => network.files.get(id)!.body,
  create: async (_token: string, name: string, body: string) => {
    network.moves.push("create " + name);
    put(name, body);
    return name;
  },
  update: async (_token: string, id: string, body: string) => {
    network.moves.push("update " + id);
    put(id, body);
  },
}));
vi.mock("./driveBooks", () => ({
  listBooks: async () => network.books,
  ensureFolder: network.ensureFolder,
  freeSpace: async () => null,
  trash: network.trash,
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string) => {
    if (cmd === "book_sync_library")
      return { books: network.local, deleted: [] };
    if (cmd === "book_sync_device") return { metered: false, freeBytes: null };
    network.moves.push(cmd);
    if (cmd === "book_sync_upload") network.books.push(copy);
    if (cmd === "book_sync_download") network.local.push(book);
  },
}));

const book: LocalBook = {
  hash: "abc",
  name: "example.epub",
  title: "Example",
  author: null,
  format: "epub",
  size: 100,
  addedAt: 5,
};
const copy: DriveBook = {
  hash: book.hash,
  id: "file",
  name: book.name,
  size: 100,
  md5: "m",
  trashed: false,
  createdTime: "2026-01-01",
};
let tick = 0;
function put(name: string, body: string) {
  network.files.set(name, {
    name,
    id: name,
    modifiedTime: new Date(++tick).toISOString(),
    body,
  });
}
function main(id: string | null) {
  put("direction.json", JSON.stringify({ version: 1, main: id }));
}
function onPhone() {
  put(
    "library-phone.json",
    buildLibraryFile("phone", [{ hash: "abc", deleted: false, at: 5 }]),
  );
}

describe("book sync with progress sync off", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("readmax.sync.off", "1");
    localStorage.setItem("readmax.books.on", "1");
    localStorage.setItem("readmax.sync.device", "pc");
    network.files.clear();
    network.books = [];
    network.local = [];
    network.moves = [];
  });

  it("finds a late phone upload on the next automatic check without another list edit", async () => {
    const { autoSyncNow } = await import("../autoSync");
    const { bookSyncStatus } = await import("./bookSync");
    main("phone");
    onPhone();
    await autoSyncNow(true);
    expect(bookSyncStatus().waitingForUpload).toBe(1);
    expect(network.moves).toEqual([]);
    network.books.push(copy);
    await autoSyncNow(false);
    expect(bookSyncStatus()).toMatchObject({
      waitingForUpload: 0,
      error: null,
    });
    expect(network.moves).toEqual(["book_sync_download"]);
    expect(network.ensureFolder).toHaveBeenCalledWith("token", false);
    expect(network.trash).not.toHaveBeenCalled();
    await autoSyncNow(false);
    expect(network.ensureFolder).toHaveBeenCalledTimes(2);
  });

  it("publishes after upload and signals when an already listed book gets a copy", async () => {
    const { bookSyncNow } = await import("./bookSync");
    main("pc");
    network.local.push(book);
    await bookSyncNow();
    expect(network.moves).toEqual([
      "book_sync_upload",
      "create library-pc.json",
    ]);
    network.moves = [];
    network.books = [];
    await bookSyncNow();
    expect(network.moves).toEqual([
      "book_sync_upload",
      "update library-pc.json",
    ]);
  });

  it("keeps local books when a replacement folder is empty", async () => {
    const { bookSyncNow } = await import("./bookSync");
    localStorage.setItem("readmax.books.seenFolder", "old-folder");
    localStorage.setItem("readmax.books.seen", JSON.stringify({ file: "abc" }));
    network.local.push(book);
    await bookSyncNow();
    expect(network.moves).toEqual([
      "book_sync_upload",
      "create library-pc.json",
    ]);
  });

  it("adopts a new main device even when the old direction was send only", async () => {
    localStorage.setItem("readmax.sync.direction", "send");
    const { autoSyncNow } = await import("../autoSync");
    main("pc");
    onPhone();
    network.books.push(copy);
    await autoSyncNow(true);
    expect(network.moves).toEqual(["create library-pc.json"]);
    network.moves = [];
    main("phone");
    await autoSyncNow(false);
    expect(network.moves).toEqual(["book_sync_download"]);
  });
});
