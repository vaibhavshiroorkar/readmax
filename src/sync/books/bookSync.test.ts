// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DriveBook, LocalBook, LocalDeleted } from "./plan";
import type { DriveFile } from "../drive";
import { buildMeta } from "../devices";
import {
  buildLibraryFile,
  parseLibraryFile,
  type LibraryEntry,
} from "./libraryFile";

const network = vi.hoisted(() => ({
  files: new Map<string, DriveFile & { body: string }>(),
  books: [] as DriveBook[],
  metered: false,
  free: null as number | null,
  failUpload: false,
  android: false,
  queues: [] as unknown[],
  local: [] as LocalBook[],
  deleted: [] as LocalDeleted[],
  moves: [] as string[],
  folders: ["folder"],
  readmaxFolders: vi.fn(async () => network.folders),
  trash: vi.fn(),
}));

vi.mock("../../account/google", () => ({
  accessToken: async () => "token",
  accountInUse: () => "reader@example.com",
}));
vi.mock("../drive", async (original) => ({
  ...(await original<typeof import("../drive")>()),
  listAll: async () => [...network.files.values()],
  download: async (_token: string, id: string) => network.files.get(id)!.body,
  create: async (_token: string, name: string, body: string) => {
    if (!name.startsWith("device-")) network.moves.push("create " + name);
    put(name, body);
    return name;
  },
  update: async (_token: string, id: string, body: string) => {
    // direction.json: a main device is carried over once.
    if (!/^(device-|direction)/.test(id)) network.moves.push("update " + id);
    put(id, body);
  },
}));
vi.mock("../../ui/platform", () => ({
  get isAndroid() {
    return network.android;
  },
}));
vi.mock("@tauri-apps/plugin-log", () => ({ error: async () => {} }));
vi.mock("./driveBooks", () => ({
  listBooks: async (_token: string, folders: string[]) =>
    network.books.filter((b) => !b.folder || folders.includes(b.folder)),
  readmaxFolders: network.readmaxFolders,
  freeSpace: async () => network.free,
  trash: network.trash,
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (
    cmd: string,
    args?: { hash?: string; parent?: string; request?: unknown },
  ) => {
    if (cmd === "book_sync_queue")
      return void network.queues.push(args?.request);
    if (cmd === "book_sync_library")
      return { books: network.local, deleted: network.deleted };
    if (cmd === "book_sync_device")
      return { metered: network.metered, freeBytes: null };
    if (cmd === "device_info") return { name: "READING-PC", test: false };
    if (cmd === "book_sync_upload" && network.failUpload)
      throw new Error("the file cannot be read");
    network.moves.push(cmd);
    if (cmd === "book_sync_upload") {
      const sent = network.local.find((b) => b.hash === args?.hash)!;
      network.books.push({
        ...copy,
        id: `up-${sent.hash}`,
        hash: sent.hash,
        name: sent.name,
        folder: args!.parent!,
      });
    }
    if (cmd === "book_sync_download") {
      network.local.push(book);
      network.deleted = [];
    }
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
  folder: "folder",
};
const stored = (): [string, string][] =>
  Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)!]);
let tick = 0;
function put(name: string, body: string) {
  network.files.set(name, {
    name,
    id: name,
    modifiedTime: new Date(Date.now() + ++tick).toISOString(),
    body,
  });
}
function main(id: string | null) {
  put("direction.json", JSON.stringify({ version: 1, main: id }));
}
function directions(devices: Record<string, string>) {
  put("direction.json", JSON.stringify({ version: 2, devices }));
}
function phoneList(entry: Partial<LibraryEntry>) {
  put(
    "library-phone.json",
    buildLibraryFile("phone", [
      { hash: "abc", deleted: false, at: 5, ...entry },
    ]),
  );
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
    network.deleted = [];
    network.moves = [];
    network.folders = ["folder"];
    network.metered = false;
    network.free = null;
    network.failUpload = false;
    network.android = false;
    network.queues = [];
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
    expect(network.readmaxFolders).toHaveBeenCalledWith("token", false);
    expect(network.trash).not.toHaveBeenCalled();
    await autoSyncNow(false);
    expect(network.readmaxFolders).toHaveBeenCalledTimes(2);
  });

  it("sends the whole library to a new account once, deleting nothing", async () => {
    // Synced with the old account until now: caches full of its files.
    const { bookSyncNow } = await import("./bookSync");
    const { forgetAccountCaches } = await import("../switchAccount");
    network.local.push(book);
    network.books.push(copy);
    await bookSyncNow();
    // The new account: empty, though its folder id happens to be the same.
    forgetAccountCaches(localStorage);
    network.files.clear();
    network.books = [];
    network.moves = [];
    await bookSyncNow();
    await bookSyncNow();
    expect(network.moves).toEqual([
      "book_sync_upload",
      "create library-pc.json",
    ]);
    expect(network.trash).not.toHaveBeenCalled();
  });

  it("sends Kindle and FictionBook books to a new account too", async () => {
    const { bookSyncNow } = await import("./bookSync");
    const { forgetAccountCaches } = await import("../switchAccount");
    const formats = ["mobi", "azw", "azw3", "fb2", "fbz"];
    network.local = formats.map((format) => ({
      ...book,
      hash: `hash-${format}`,
      name: `book.${format}`,
      format,
    }));
    await bookSyncNow();
    forgetAccountCaches(localStorage);
    network.files.clear();
    network.books = [];
    network.moves = [];
    await bookSyncNow();
    await bookSyncNow();
    expect(network.books.map((b) => b.name).sort()).toEqual(
      formats.map((f) => `book.${f}`).sort(),
    );
    const list = parseLibraryFile(network.files.get("library-pc.json")!.body);
    expect(list.books.map((b) => b.format).sort()).toEqual([...formats].sort());
    expect(list.books.every((b) => !b.deleted)).toBe(true);
    expect(network.trash).not.toHaveBeenCalled();
  });

  it("counts the books only Drive has", async () => {
    const { booksOnlyInDrive } = await import("./bookSync");
    network.local.push(book);
    network.books.push(
      copy,
      { ...copy, id: "f2", hash: "far" },
      { ...copy, id: "f3", hash: "far" },
      { ...copy, id: "f4", hash: "gone", trashed: true },
    );
    expect(await booksOnlyInDrive()).toBe(1);
  });

  it("starts nothing while an account switch holds sync", async () => {
    const { bookSyncNow } = await import("./bookSync");
    const { holdSync } = await import("../hold");
    network.local.push(book);
    holdSync(true);
    await bookSyncNow();
    expect(network.moves).toEqual([]);
    holdSync(false);
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_upload");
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

  it("uploads again after Google hid the folder, deleting on neither side", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    network.books = [copy];
    onPhone();
    await bookSyncNow();
    for (const folders of [["folder"], ["new"]]) {
      // The same folder listed as empty, then a new one in its place.
      network.folders = folders;
      network.books = [];
      network.moves = [];
      await bookSyncNow();
      expect(network.moves).toContain("book_sync_upload");
      expect(network.moves).not.toContain("book_sync_delete");
      expect(network.books.map((b) => [b.hash, b.folder])).toEqual([
        [book.hash, folders[0]],
      ]);
    }
    expect(network.trash).not.toHaveBeenCalled();
    // What the phone reads next names no delete.
    const list = parseLibraryFile(network.files.get("library-pc.json")!.body);
    expect(list.books.map((e) => [e.hash, e.deleted])).toEqual([
      [book.hash, false],
    ]);
  });

  it("leaves the book in Drive and on the phone after Keep one copy on the PC", async () => {
    // Each device has its own storage and its own library.
    const devices: Record<
      string,
      { store: [string, string][]; local: LocalBook[] }
    > = {
      pc: { store: stored(), local: [book] },
      phone: {
        store: [...stored(), ["readmax.sync.device", "phone"]],
        local: [{ ...book, name: "phone.epub", addedAt: 3 }],
      },
    };
    const syncOn = async (name: string) => {
      const d = devices[name];
      localStorage.clear();
      for (const [k, v] of d.store) localStorage.setItem(k, v);
      network.local = d.local;
      vi.resetModules();
      const { bookSyncNow, bookSyncStatus } = await import("./bookSync");
      await bookSyncNow();
      expect(bookSyncStatus().error).toBeNull();
      d.store = stored();
    };
    network.books = [copy];
    await syncOn("pc");
    await syncOn("phone");
    // Two files of one book are one entry for sync. Keep one copy deletes a
    // file, so the entry now names the other one (Rust: problems.rs,
    // keeping_one_copy_deletes_the_others).
    devices.pc.local = [{ ...book, name: "the-kept-one.epub" }];
    network.moves = [];
    for (const name of ["pc", "phone", "pc", "phone"]) await syncOn(name);
    expect(network.trash).not.toHaveBeenCalled();
    expect(network.moves).not.toContain("book_sync_delete");
    expect(network.moves).not.toContain("book_sync_upload");
    expect(network.books).toEqual([copy]);
    for (const name of ["pc", "phone"]) {
      const list = parseLibraryFile(
        network.files.get(`library-${name}.json`)!.body,
      );
      expect(list.books.map((e) => [e.hash, e.deleted])).toEqual([
        [book.hash, false],
      ]);
      expect(devices[name].local).toHaveLength(1);
    }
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

  it("finds the phone's books in the folder it moved, from a second folder", async () => {
    const { bookSyncNow, booksOnlyInDrive } = await import("./bookSync");
    // The PC synced to its own folder until this version.
    localStorage.setItem("readmax.books.seenFolder", "second");
    localStorage.setItem("readmax.books.seen", JSON.stringify({ own: "pc1" }));
    const mine = { ...book, hash: "pc1", name: "mine.epub" };
    const fresh = { ...book, hash: "pc2", name: "fresh.epub" };
    network.local.push(mine, fresh);
    network.folders = ["moved", "second"];
    network.books.push(
      { ...copy, folder: "moved" },
      { ...copy, id: "own", hash: "pc1", folder: "second" },
    );
    onPhone();
    expect(await booksOnlyInDrive()).toBe(1);
    await bookSyncNow();
    // The phone's book arrives; only the new one uploads, to the old folder.
    expect(network.moves).toEqual([
      "book_sync_download",
      "book_sync_upload",
      "create library-pc.json",
    ]);
    expect(network.books.find((b) => b.hash === "pc2")?.folder).toBe("moved");
    expect(network.trash).not.toHaveBeenCalled();
  });

  it("moves nothing after the user moves a book to another Drive folder", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    network.books = [copy];
    await bookSyncNow();
    network.moves = [];
    network.books = [{ ...copy, folder: null }];
    await bookSyncNow();
    expect(network.moves).toEqual([]);
    expect(network.trash).not.toHaveBeenCalled();
  });

  it("deletes nothing when one of two folders goes away", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    for (const [left, gone] of [
      ["a", "b"],
      ["b", "a"],
    ]) {
      network.folders = ["a", "b"];
      network.books = [{ ...copy, folder: gone }];
      await bookSyncNow();
      network.moves = [];
      network.folders = [left];
      await bookSyncNow();
      expect(network.moves).not.toContain("book_sync_delete");
      expect(network.moves).toContain("book_sync_upload");
    }
  });

  it("still sees a copy deleted in Drive when another folder turned up", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    network.books = [copy];
    await bookSyncNow();
    network.moves = [];
    network.folders = ["older", "folder"];
    network.books = [{ ...copy, trashed: true }];
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_delete");
  });

  it("names the device it waits for, and leaves out what cannot come", async () => {
    const { bookSyncNow, bookSyncStatus } = await import("./bookSync");
    const entry = (hash: string, size: number) => ({
      hash,
      size,
      at: 5,
      deleted: false,
    });
    put(
      "library-phone.json",
      buildLibraryFile("phone", [entry("a", 10), entry("b", 0)]),
    );
    put(
      "device-phone.json",
      buildMeta({
        kind: "android",
        name: "Pixel 8",
        test: false,
        uploads: { hold: "wifi", background: false },
      }),
    );
    put("library-old.json", buildLibraryFile("old", [entry("c", 10)]));
    network.files.get("library-old.json")!.modifiedTime =
      "2025-01-01T00:00:00Z";
    await bookSyncNow();
    expect(bookSyncStatus()).toMatchObject({
      waitingForUpload: 1,
      waitingOn: [{ kind: "android", name: "Pixel 8", books: 1 }],
      error: null,
    });
    // Not counted is not deleted.
    expect(network.trash).not.toHaveBeenCalled();
    expect(network.moves).toEqual(["create library-pc.json"]);
    // The old device writes a file again: its book counts again.
    put("positions-old.json", "{}");
    await bookSyncNow();
    expect(bookSyncStatus().waitingForUpload).toBe(2);
    // The user's own name for the phone wins.
    put(
      "names.json",
      JSON.stringify({ version: 1, names: { phone: "Work phone" } }),
    );
    await bookSyncNow();
    expect(bookSyncStatus().waitingOn.map((w) => w.name)).toContain(
      "Work phone",
    );
  });

  it("still syncs when the device names cannot be read", async () => {
    const { bookSyncNow, bookSyncStatus } = await import("./bookSync");
    onPhone();
    put("names.json", "not json");
    await bookSyncNow();
    expect(bookSyncStatus()).toMatchObject({
      waitingForUpload: 1,
      waitingOn: [{ kind: null, name: null, books: 1 }],
      error: null,
    });
  });

  it("tells the other devices what holds this one's uploads", async () => {
    const { bookSyncNow, setBookSyncOn } = await import("./bookSync");
    const hold = () =>
      (
        JSON.parse(network.files.get("device-pc.json")!.body) as {
          uploads: { hold: string | null };
        }
      ).uploads.hold;
    network.local.push(book);
    network.free = 100;
    await bookSyncNow();
    expect(hold()).toBe("driveFull");
    network.free = null;
    network.failUpload = true;
    await bookSyncNow();
    expect(hold()).toBe("error");
    network.failUpload = false;
    await bookSyncNow();
    expect(hold()).toBeNull();
    setBookSyncOn(false);
    await vi.waitFor(() => expect(hold()).toBe("off"));
  });

  it("hands a phone's uploads to the background job, the list first", async () => {
    network.android = true;
    network.metered = true;
    const { bookSyncNow, bookSyncStatus, setBookSyncOn, setUseMobileData } =
      await import("./bookSync");
    const big = { ...book, hash: "big", size: 5 * 1024 ** 3 };
    network.local.push(book, big);
    network.free = 3 * 1024 ** 3;
    await bookSyncNow();
    const request = {
      account: "reader@example.com",
      folder: "folder",
      mobileData: false,
      hashes: ["abc"],
    };
    expect(network.queues).toEqual([request]);
    // The others need the list to know the copies the job will bring.
    expect(network.moves).toEqual(["create library-pc.json"]);
    expect(bookSyncStatus()).toMatchObject({ waitingForWifi: 1, driveFull: 1 });
    expect(network.files.get("device-pc.json")!.body).toContain(
      '"uploads":{"hold":"wifi","background":true}',
    );

    // Mobile data allowed: the page uploads, with the job as its backup.
    network.queues = [];
    network.moves = [];
    setUseMobileData(true);
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_upload");
    expect(network.queues[0]).toEqual({ ...request, mobileData: true });
    expect(network.queues[network.queues.length - 1]).toBeNull();

    network.queues = [];
    setBookSyncOn(false);
    await vi.waitFor(() => expect(network.queues).toEqual([null]));
  });

  it("lists the books once, though it writes before and after uploading", async () => {
    network.android = true;
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    await bookSyncNow();
    expect(network.moves).toEqual([
      "create library-pc.json",
      "book_sync_upload",
      "update library-pc.json",
    ]);
  });

  it("leaves the job its list when the page's own upload fails", async () => {
    network.android = true;
    network.failUpload = true;
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    await bookSyncNow();
    expect(network.queues).toHaveLength(1);
    expect(network.queues[0]).not.toBeNull();
  });

  it("keeps a delete made while it only got to itself, and gets the book back", async () => {
    const { bookSyncNow } = await import("./bookSync");
    directions({ pc: "receive" });
    onPhone();
    network.local.push(book);
    network.books.push(copy);
    await bookSyncNow();
    network.local = [];
    network.deleted = [{ hash: "abc", deletedAt: 900 }];
    await bookSyncNow();
    // Its own library keeps the delete for now.
    expect(network.moves).toEqual([]);

    directions({});
    network.metered = network.android = true;
    await bookSyncNow();
    network.metered = network.android = false;
    // Waiting for Wi-Fi did not make it forget.
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_download");
    expect(network.files.get("library-pc.json")!.body).not.toContain(
      '"deleted":true',
    );
    expect(network.trash).not.toHaveBeenCalled();

    // Deleted again, now both ways: this time it goes out.
    network.local = [];
    network.deleted = [{ hash: "abc", deletedAt: 9000 }];
    await bookSyncNow();
    expect(network.files.get("library-pc.json")!.body).toContain(
      '"deleted":true',
    );
    expect(network.trash).toHaveBeenCalledWith("token", "file");
  });

  it("gets a book back that only this device had listed", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    network.books.push(copy);
    await bookSyncNow();
    directions({ pc: "receive" });
    network.local = [];
    network.deleted = [{ hash: "abc", deletedAt: 900 }];
    await bookSyncNow();
    directions({});
    network.moves = [];
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_download");
    expect(network.trash).not.toHaveBeenCalled();
  });

  it("still sends a delete it had sent before it only got", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.deleted = [{ hash: "abc", deletedAt: 900 }];
    await bookSyncNow();
    directions({ pc: "receive" });
    await bookSyncNow();
    directions({});
    onPhone();
    network.books.push(copy);
    await bookSyncNow();
    expect(network.moves).not.toContain("book_sync_download");
    expect(network.trash).toHaveBeenCalledWith("token", "file");
  });

  it.each(["both", "receive"])(
    "keeps its books after only sending, now %s, though others deleted them",
    async (now) => {
      const { bookSyncNow } = await import("./bookSync");
      directions({ pc: "send" });
      network.local.push(book);
      network.books.push(copy);
      await bookSyncNow();
      // The phone deletes the book and trashes the copy.
      phoneList({ deleted: true, at: 900 });
      network.books = [{ ...copy, trashed: true }];
      network.moves = [];
      await bookSyncNow();
      await bookSyncNow();
      // Only sending: it neither deletes the book nor fights over it.
      expect(network.moves).toEqual([]);

      directions(now === "both" ? {} : { pc: now });
      await bookSyncNow();
      await bookSyncNow();
      expect(network.moves).not.toContain("book_sync_delete");
      if (now === "both") {
        expect(network.moves).toContain("book_sync_upload");
        // Newer than the phone's delete, so the phone takes it back.
        const mine = parseLibraryFile(
          network.files.get("library-pc.json")!.body,
        );
        expect(mine.books[0]).toMatchObject({ deleted: false, at: 901 });
      }
      // A delete made after the change does arrive.
      phoneList({ deleted: true, at: 2000 });
      await bookSyncNow();
      expect(network.moves).toContain("book_sync_delete");
    },
  );

  it("takes no copy trashed in Drive for a delete right after a change", async () => {
    const { bookSyncNow } = await import("./bookSync");
    directions({ pc: "receive" });
    network.local.push(book);
    network.books = [copy];
    await bookSyncNow();
    network.books = [{ ...copy, trashed: true }];
    directions({});
    await bookSyncNow();
    expect(network.moves).not.toContain("book_sync_delete");
    expect(network.moves).toContain("book_sync_upload");
  });

  it("empties the background list of a phone that only gets", async () => {
    network.android = true;
    const { bookSyncNow } = await import("./bookSync");
    directions({ pc: "receive" });
    network.local.push(book);
    await bookSyncNow();
    expect(network.queues).toEqual([null]);
    expect(network.moves).toEqual([]);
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

  /** Joins the account in `network`, as a sign-in does. */
  async function join(choice: "combine" | "mine" | "theirs", hold = true) {
    const { planJoin } = await import("../join");
    const { readAccountLibrary } = await import("../accountLibrary");
    const { forgetAccountCaches } = await import("../switchAccount");
    const files = [...network.files.values()];
    const download = async (_t: string, id: string) =>
      network.files.get(id)!.body;
    const plan = planJoin({
      choice,
      hold,
      account: await readAccountLibrary(
        "token",
        files,
        { download },
        network.books,
      ),
      local: {
        books: network.local,
        deleted: network.deleted,
        snap: {},
        known: () => true,
        places: [],
      },
      storage: localStorage,
      email: "new@x.com",
      now: 1000,
    });
    forgetAccountCaches(localStorage);
    for (const [k, v] of Object.entries(plan.storage))
      localStorage.setItem(k, v);
  }
  const mineOnly = { ...book, hash: "mine", name: "mine.epub" };
  const listedHere = () =>
    parseLibraryFile(network.files.get("library-pc.json")!.body).books.map(
      (b) => b.hash,
    );

  it("never sends the books kept here, nor lists or queues them", async () => {
    network.android = true;
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(mineOnly);
    onPhone();
    network.books.push(copy);
    await join("theirs");
    await bookSyncNow();
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_download");
    expect(network.moves).not.toContain("book_sync_upload");
    expect(listedHere()).toEqual(["abc"]);
    expect(network.queues.every((q) => q === null)).toBe(true);
  });

  it("sends the books kept here once the user asks", async () => {
    const { bookSyncNow } = await import("./bookSync");
    const { joinKept } = await import("../keptOut");
    network.local.push(mineOnly);
    onPhone();
    await join("theirs");
    await bookSyncNow();
    joinKept(localStorage, "here");
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_upload");
    expect(listedHere()).toEqual(["mine"]);
  });

  it("leaves the account's other books there until the user asks", async () => {
    const { bookSyncNow } = await import("./bookSync");
    const { joinKept } = await import("../keptOut");
    network.local.push(mineOnly);
    onPhone();
    network.books.push(copy);
    await join("mine");
    await bookSyncNow();
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_upload");
    expect(network.moves).not.toContain("book_sync_download");
    expect(network.trash).not.toHaveBeenCalled();
    joinKept(localStorage, "there");
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_download");
  });

  it("does not trash the new account's copy of a book deleted here before", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.deleted.push({ hash: "abc", deletedAt: 500 });
    onPhone();
    network.books.push(copy);
    await join("mine");
    await bookSyncNow();
    expect(network.trash).not.toHaveBeenCalled();
    expect(network.moves).not.toContain("book_sync_download");
  });

  it("brings such a book back for Combine", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.deleted.push({ hash: "abc", deletedAt: 500 });
    onPhone();
    network.books.push(copy);
    await join("combine");
    await bookSyncNow();
    expect(network.trash).not.toHaveBeenCalled();
    expect(network.moves).toContain("book_sync_download");
  });

  it.each(["combine", "mine", "theirs"] as const)(
    "keeps a book here that the account deleted before (%s)",
    async (choice) => {
      const { bookSyncNow } = await import("./bookSync");
      network.local.push(book);
      phoneList({ deleted: true, at: 5000 });
      await join(choice);
      await bookSyncNow();
      expect(network.moves).not.toContain("book_sync_delete");
    },
  );

  it("still deletes on both sides after the join", async () => {
    const { bookSyncNow } = await import("./bookSync");
    network.local.push(book);
    onPhone();
    network.books.push(copy);
    await join("combine");
    await bookSyncNow();
    phoneList({ deleted: true, at: 9000 });
    await bookSyncNow();
    expect(network.moves).toContain("book_sync_delete");
  });

  it("does not count books left in an account as still to download", async () => {
    const { booksOnlyInDrive } = await import("./bookSync");
    onPhone();
    network.books.push(copy);
    await join("mine");
    expect(await booksOnlyInDrive()).toBe(0);
  });

  it("can be waited for after it was turned off in the middle of a run", async () => {
    const { bookSyncIdle, bookSyncNow, bookSyncStatus, setBookSyncOn } =
      await import("./bookSync");
    network.local.push(book);
    void bookSyncNow();
    setBookSyncOn(false);
    expect(bookSyncStatus().running).toBe(true);
    await bookSyncIdle();
    expect(bookSyncStatus().running).toBe(false);
  });
});
