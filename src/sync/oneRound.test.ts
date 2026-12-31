// @vitest-environment jsdom
// Sync now with sync off: one round against a fake Drive, then off again.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalBook, LocalDeleted, DriveBook } from "./books/plan";
import { buildLibraryFile } from "./books/libraryFile";
import type { OrganizationState } from "./organization";
import type { memoryDrive } from "./testing/memoryDrive";

const pc = vi.hoisted(() => ({
  drive: null as unknown as ReturnType<typeof memoryDrive>,
  token: "token" as string | null,
  offline: false,
  metered: false,
  android: false,
  moves: [] as string[],
  local: [] as LocalBook[],
  deleted: [] as LocalDeleted[],
  copies: [] as DriveBook[],
  trash: vi.fn(),
  groups: [] as string[],
}));

vi.mock("../account/google", () => ({
  accessToken: async () => pc.token,
  accountInUse: () => null,
}));
vi.mock("@tauri-apps/plugin-log", () => ({ error: async () => {} }));
vi.mock("../ui/platform", () => ({
  get isAndroid() {
    return pc.android;
  },
}));
vi.mock("./drive", async (original) => {
  const online = () => {
    if (pc.offline) throw new TypeError("Failed to fetch");
    return pc.drive.store;
  };
  return {
    ...(await original<typeof import("./drive")>()),
    listAll: async () => online().listAll(),
    download: async (t: string, id: string) => online().download(t, id),
    create: async (t: string, n: string, b: string) => online().create(t, n, b),
    update: async (t: string, id: string, b: string) =>
      online().update(t, id, b),
  };
});
vi.mock("./books/driveBooks", () => ({
  readmaxFolders: async () => ["folder"],
  listBooks: async () => pc.copies,
  freeSpace: async () => null,
  trash: pc.trash,
}));
const book = (hash: string): LocalBook => ({
  hash,
  name: `${hash}.epub`,
  title: hash,
  author: null,
  format: "epub",
  size: 100,
  addedAt: 5,
});
const copy = (hash: string): DriveBook => ({
  hash,
  id: `copy-${hash}`,
  name: `${hash}.epub`,
  size: 100,
  md5: "m",
  trashed: false,
  createdTime: "2026-01-01",
  folder: "folder",
});
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => {
    // An empty queue is only the job being cleared.
    const cleared = cmd === "book_sync_queue" && !args?.request;
    if (/^book_sync_(?!library|device)/.test(cmd) && !cleared)
      pc.moves.push(cmd.replace("book_sync_", ""));
    switch (cmd) {
      case "book_sync_library":
        return { books: pc.local, deleted: pc.deleted };
      case "book_sync_device":
        return { metered: pc.metered, freeBytes: null };
      case "book_sync_upload":
        return void pc.copies.push(copy(args!.hash as string));
      case "book_sync_download":
        return void pc.local.push(book((args!.copy as { hash: string }).hash));
      case "sync_library_state":
        return {
          library: "lib",
          hashes: pc.local.map((b) => b.hash),
          groups: pc.groups.map((name) => ({ name, position: null })),
          members: [],
          tags: [],
          titles: [],
          readMarks: [],
          favourites: [],
          tierLists: [],
          tierBooks: [],
        } satisfies OrganizationState;
      case "sync_apply_library":
        for (const g of (args!.changes as { groups: { name: string }[] })
          .groups)
          if (!pc.groups.includes(g.name)) pc.groups.push(g.name);
        return;
      case "sync_marks_state":
        return { library: "lib", books: [], marks: [] };
      case "device_info":
        return { name: "PC", test: false };
      default:
        return [];
    }
  },
}));

async function load() {
  const [round, sync, books, auto] = await Promise.all([
    import("./oneRound"),
    import("./sync"),
    import("./books/bookSync"),
    import("./autoSync"),
  ]);
  return { ...round, ...sync, ...books, ...auto };
}
const sentGroups = () =>
  Object.entries(
    (
      JSON.parse(pc.drive.body("settings-pc.json") ?? '{"registers":{}}') as {
        registers: Record<string, { v: unknown }>;
      }
    ).registers,
  ).filter(([key]) => key.startsWith("group."));

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  localStorage.setItem("readmax.sync.device", "pc");
  localStorage.setItem("readmax.books.on", "1");
  const { memoryDrive } = await import("./testing/memoryDrive");
  pc.drive = memoryDrive();
  Object.assign(pc, {
    token: "token",
    offline: false,
    metered: false,
    android: false,
    moves: [],
    local: [book("mine")],
    deleted: [],
    copies: [],
    groups: ["Fiction"],
  });
  pc.trash.mockClear();
});

describe("Sync now with sync off", () => {
  it("syncs everything once and leaves sync off", async () => {
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    expect(pc.moves).toContain("upload");
    expect(sentGroups()).toHaveLength(1);
    expect(s.syncStatus()).toMatchObject({ on: false, error: null });
    expect(s.syncStatus().lastSynced).not.toBeNull();
    expect(s.bookSyncStatus()).toMatchObject({ on: false, error: null });
    expect(localStorage.getItem("readmax.sync.off")).toBe("1");
    expect(localStorage.getItem("readmax.books.on")).toBeNull();
  });

  it("does nothing by itself afterwards", async () => {
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    pc.drive.store.listAll.mockClear();
    pc.local.push(book("later"));
    await s.autoSyncNow(true);
    await s.syncNow();
    await s.bookSyncNow();
    expect(pc.drive.store.listAll).not.toHaveBeenCalled();
    expect(pc.copies.map((c) => c.hash)).toEqual(["mine"]);
  });

  it("deletes nothing for what changed on either side meanwhile", async () => {
    const s = await load();
    await s.syncNow();
    await s.bookSyncNow();
    s.turnSyncOff();
    await s.bookSyncIdle();
    // Meanwhile: a book and a group here, a book on the phone.
    pc.local.push(book("new-here"));
    pc.groups.push("Poetry");
    pc.copies.push(copy("new-there"));
    await pc.drive.store.create(
      "",
      "library-phone.json",
      buildLibraryFile("phone", [
        { hash: "mine", deleted: false, at: 5 },
        { hash: "new-there", deleted: false, at: 6 },
      ]),
    );
    pc.moves = [];
    await s.syncOneRound();
    expect(pc.local.map((b) => b.hash)).toEqual([
      "mine",
      "new-here",
      "new-there",
    ]);
    expect(pc.copies).toHaveLength(3);
    expect(pc.moves).not.toContain("delete");
    expect(pc.trash).not.toHaveBeenCalled();
    expect(sentGroups().map(([, r]) => r.v !== null)).toEqual([true, true]);
  });

  it("leaves books out when they were off before", async () => {
    const s = await load();
    s.setBookSyncOn(false);
    s.turnSyncOff();
    expect(s.roundHasBooks()).toBe(false);
    await s.syncOneRound();
    expect(pc.moves).not.toContain("upload");
    expect(sentGroups()).toHaveLength(1);
  });

  it("leaves books out when sync was turned off before 0.5.15", async () => {
    localStorage.setItem("readmax.sync.off", "1");
    localStorage.removeItem("readmax.books.on");
    const s = await load();
    expect(s.roundHasBooks()).toBe(false);
    await s.syncOneRound();
    expect(pc.moves).not.toContain("upload");
    expect(sentGroups()).toHaveLength(1);
  });

  it("follows this device's direction", async () => {
    await pc.drive.store.create(
      "",
      "direction.json",
      JSON.stringify({ version: 2, devices: { pc: "receive" } }),
    );
    pc.copies.push(copy("theirs"));
    await pc.drive.store.create(
      "",
      "library-phone.json",
      buildLibraryFile("phone", [{ hash: "theirs", deleted: false, at: 6 }]),
    );
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    expect(pc.moves).toContain("download");
    expect(pc.moves).not.toContain("upload");
    expect(pc.drive.names()).not.toContain("settings-pc.json");
  });

  it("leaves no upload job behind on a phone", async () => {
    pc.android = true;
    pc.metered = true;
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    expect(pc.moves).not.toContain("upload");
    expect(pc.moves).not.toContain("queue");
    expect(s.bookSyncStatus().waitingForWifi).toBe(1);
  });

  it("still tells the other devices that book sync is off here", async () => {
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    expect(
      JSON.parse(pc.drive.body("device-pc.json")!) as unknown,
    ).toMatchObject({ uploads: { hold: "off" } });
  });

  it("says when it is offline, without promising to try again", async () => {
    pc.offline = true;
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    for (const { on, error } of [s.syncStatus(), s.bookSyncStatus()]) {
      expect(on).toBe(false);
      expect(error).toBe("Offline. Connect, then try again.");
    }
  });

  it("says when the sign-in has ended", async () => {
    pc.token = null;
    const s = await load();
    s.turnSyncOff();
    await s.syncOneRound();
    expect(s.syncStatus().error).toMatch(/Sign in/);
  });

  it("goes on as usual when sync is turned on during the round", async () => {
    const s = await load();
    s.turnSyncOff();
    const round = s.syncOneRound();
    s.setSyncOn(true);
    await round;
    await s.syncIdle();
    expect(s.syncStatus()).toMatchObject({ on: true, running: false });
  });
});
