import { describe, expect, it, vi } from "vitest";
import {
  addPlace,
  addToPlace,
  mergePlaces,
  orderInPlace,
  orderPlaceGroups,
  type Place,
} from "../library/places";
import { readKeptOut } from "./keptOut";
import { syncPlaces } from "./placesSync";
import { memoryDrive, memoryStorage, twoAccounts } from "./testing/memoryDrive";
import type { Choice, LocalLibrary } from "./join";
import {
  ACCOUNT_CACHE_KEYS,
  carryFiles,
  forgetAccountCaches,
  libraryDevices,
  movedTo,
  parseMoved,
  switchAccount,
  type SwitchDeps,
} from "./switchAccount";

const NOTHING: LocalLibrary = {
  books: [],
  deleted: [],
  snap: {},
  known: () => true,
  places: [],
};
const book = (hash: string) => ({
  hash,
  title: hash,
  author: null,
  format: "epub",
  size: 1,
  name: hash,
  addedAt: 5,
});
const WITH_BOOKS = { ...NOTHING, books: [book("a"), book("both")] };

function deps(
  accounts: ReturnType<typeof twoAccounts>,
  patch: Partial<SwitchDeps> = {},
) {
  const base = {
    store: accounts.store,
    device: "pc",
    storage: memoryStorage(),
    now: () => 1000,
    oldToken: async () => "old-token" as string | null,
    whoAmI: async (t: string) =>
      t === "old-token" ? "old@example.com" : "new@example.com",
    begin: vi.fn(async () => "new-token"),
    commit: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    local: async () => WITH_BOOKS,
    driveBooks: async () => [],
    setPlaces: vi.fn(),
    choose: vi.fn(async (): Promise<Choice | null> => "combine"),
  };
  return { ...base, ...patch } as typeof base;
}
const signedOut = { oldToken: async () => null };

const library = (device: string, ...hashes: string[]) =>
  JSON.stringify({
    version: 1,
    device,
    books: hashes.map((hash) => ({ hash, at: 5, deleted: false })),
  });
const places = (...list: object[]) =>
  JSON.stringify({ version: 1, device: "x", places: list });
const settings = (registers: object) =>
  JSON.stringify({ version: 1, device: "x", kind: "android", registers });

const OLD = {
  "positions-pc.json": "pc positions",
  "settings-pc.json": settings({}),
  "positions-phone.json": "phone positions",
  "library-phone.json": library("phone", "p"),
  "places-phone.json": places(),
  "settings-phone.json": settings({ look: { v: "dark", at: 3 } }),
  "device-phone.json": "phone name",
  "names.json": "names",
  "direction.json": '{"version":1,"main":"pc"}',
};
const TABLET = { "library-tablet.json": library("tablet", "both", "t") };

describe("which files ride along", () => {
  it("takes the other devices' files and the account files, not this device's", () => {
    const listed = Object.keys(OLD).map((name, i) => ({
      id: String(i),
      name,
      modifiedTime: "",
    }));
    listed.push({ id: "x", name: "moved.json", modifiedTime: "" });
    expect(
      carryFiles(listed, "pc")
        .map((f) => f.name)
        .sort(),
    ).toEqual([
      "device-phone.json",
      "library-phone.json",
      "names.json",
      "places-phone.json",
      "positions-phone.json",
      "settings-phone.json",
    ]);
  });

  it("counts the devices that keep a library in an account", () => {
    const listed = [
      "positions-a.json",
      "settings-a.json",
      "library-b.json",
      "device-c.json",
      "names.json",
    ].map((name) => ({ id: name, name, modifiedTime: "" }));
    // A device name file alone is no library.
    expect(libraryDevices(listed).sort()).toEqual(["a", "b"]);
  });
});

describe("account caches", () => {
  it("forgets file ids and pushed digests but keeps the settings registers", () => {
    const storage = memoryStorage({
      "readmax.sync.pushed": "1",
      "readmax.sync.marksRead": "{}",
      "readmax.sync.marksPushed": "1",
      "readmax.books.seen": "{}",
      "readmax.books.seenFolder": "folder",
      "readmax.sync.registers": "{}",
      "readmax.sync.seen": "{}",
      "readmax.sync.device": "pc",
      "readmax.books.origins": "{}",
    });
    forgetAccountCaches(storage);
    expect([...storage.map.keys()].sort()).toEqual([
      "readmax.books.origins",
      "readmax.sync.device",
      "readmax.sync.registers",
      "readmax.sync.seen",
    ]);
    expect(ACCOUNT_CACHE_KEYS).not.toContain("readmax.sync.registers");
  });
});

describe("the moved marker", () => {
  it("reads the address it points to", () => {
    expect(parseMoved('{"version":1,"to":"a@b.c","at":5}')).toEqual({
      to: "a@b.c",
      at: 5,
    });
    expect(parseMoved('{"version":2,"to":"a@b.c"}')).toBeNull();
    expect(parseMoved("not json")).toBeNull();
  });

  it("is found in a listing", async () => {
    const a = memoryDrive({ "moved.json": '{"version":1,"to":"n@x","at":1}' });
    const listed = await a.store.listAll();
    expect(await movedTo("t", listed, a.store)).toBe("n@x");
    expect(await movedTo("t", [], a.store)).toBeNull();
  });
});

describe("switching", () => {
  it("moves to an empty account without asking", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts);
    expect(await switchAccount(d)).toEqual({
      kind: "joined",
      from: "old@example.com",
      to: "new@example.com",
      choice: "mine",
      why: "emptyAccount",
    });
    expect(d.choose).not.toHaveBeenCalled();
    expect(d.commit).toHaveBeenCalledOnce();
    expect(d.cancel).not.toHaveBeenCalled();
    // The phone's files came along; this device's own come from its sync.
    // Directions belong to the account and stay.
    expect(accounts.fresh.names()).toEqual([
      "device-phone.json",
      "library-phone.json",
      "names.json",
      "places-phone.json",
      "positions-phone.json",
      "settings-phone.json",
    ]);
    expect(accounts.fresh.body("library-phone.json")).toBe(
      OLD["library-phone.json"],
    );
    // The old account keeps everything, plus a pointer to the new one.
    expect(parseMoved(accounts.old.body("moved.json")!)).toEqual({
      to: "new@example.com",
      at: 1000,
    });
    expect(accounts.old.names()).toHaveLength(Object.keys(OLD).length + 1);
  });

  it("copies no delete along, and skips a file it cannot read", async () => {
    const live = addPlace([], "Kept", 1)[0];
    const accounts = twoAccounts({
      "library-phone.json": JSON.stringify({
        version: 1,
        device: "phone",
        books: [
          { hash: "t", at: 900, deleted: true },
          { hash: "p", at: 5, deleted: false },
        ],
      }),
      "places-phone.json": places(live, { ...live, id: "x", deleted: true }),
      "settings-phone.json": settings({
        "group.a": { v: null, at: 900 },
        "favourite.aa": { v: true, at: 4 },
        "favourite.bb": { v: null, at: 900 },
        look: { v: "dark", at: 3 },
      }),
      "settings-later.json": '{"version":9}',
      "marks-phone.json": JSON.stringify({
        version: 1,
        device: "phone",
        marks: [
          { id: "a", kind: "bookmark", deleted: false },
          { id: "b", kind: "bookmark", deleted: true },
          // From a newer version: not this one's to drop.
          { id: "c", kind: "highlight", deleted: false },
        ],
      }),
    });
    await switchAccount(deps(accounts));
    const at = (name: string) => JSON.parse(accounts.fresh.body(name)!);
    expect(at("library-phone.json").books).toEqual([
      { hash: "p", at: 5, deleted: false },
    ]);
    expect(at("places-phone.json").places).toHaveLength(1);
    expect(at("settings-phone.json").registers).toEqual({
      "favourite.aa": { v: true, at: 4 },
      look: { v: "dark", at: 3 },
    });
    expect(accounts.fresh.names()).not.toContain("settings-later.json");
    const { marks } = at("marks-phone.json") as { marks: { id: string }[] };
    expect(marks.map((m) => m.id)).toEqual(["a", "c"]);
  });

  it("clears the caches before the new account is in use", async () => {
    const accounts = twoAccounts(OLD);
    const storage = memoryStorage({
      "readmax.sync.pushed": "1",
      "readmax.books.direction": "receive",
    });
    const commit = vi.fn(async () => {
      expect(storage.getItem("readmax.sync.pushed")).toBeNull();
      expect(storage.getItem("readmax.books.direction")).toBeNull();
    });
    await switchAccount(deps(accounts, { storage, commit }));
    expect(commit).toHaveBeenCalledOnce();
  });

  it("asks when both hold a library, and keeps that account's files", async () => {
    const accounts = twoAccounts(OLD, { ...TABLET, "names.json": "new names" });
    const d = deps(accounts);
    expect(await switchAccount(d)).toMatchObject({
      kind: "joined",
      choice: "combine",
      why: "asked",
    });
    expect(d.choose).toHaveBeenCalledWith({
      email: "new@example.com",
      here: 2,
      there: 2,
      both: 1,
      devices: 1,
      choices: ["combine", "mine", "theirs"],
    });
    expect(accounts.fresh.body("names.json")).toBe("new names");
    expect(accounts.fresh.body("library-tablet.json")).toBe(
      TABLET["library-tablet.json"],
    );
    expect(accounts.fresh.names()).toContain("library-phone.json");
  });

  it("copies nothing, and leaves no marker, for The account's library", async () => {
    const accounts = twoAccounts(OLD, TABLET);
    const storage = memoryStorage();
    const choose = vi.fn(async (): Promise<Choice> => "theirs");
    await switchAccount(deps(accounts, { storage, choose }));
    expect(accounts.fresh.names()).toEqual(["library-tablet.json"]);
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
    expect(readKeptOut(storage).here.books).toEqual(["a"]);
  });

  it("changes nothing anywhere when the question is cancelled", async () => {
    const accounts = twoAccounts(OLD, TABLET);
    const storage = memoryStorage({ "readmax.sync.pushed": "1" });
    const d = deps(accounts, { storage, choose: vi.fn(async () => null) });
    expect(await switchAccount(d)).toEqual({ kind: "cancelled" });
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(d.commit).not.toHaveBeenCalled();
    expect(d.setPlaces).not.toHaveBeenCalled();
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
    expect(accounts.fresh.names()).toEqual(["library-tablet.json"]);
    expect([...storage.map]).toEqual([["readmax.sync.pushed", "1"]]);
  });

  it("refuses the account already in use", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, { whoAmI: async () => "old@example.com" });
    expect(await switchAccount(d)).toEqual({ kind: "same" });
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(d.commit).not.toHaveBeenCalled();
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
  });

  it("matches the same account whatever the letter case", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, {
      whoAmI: async (t) =>
        t === "old-token" ? "Old@Example.com" : "old@example.com",
    });
    expect(await switchAccount(d)).toEqual({ kind: "same" });
  });

  it("removes a marker left in the new account by an earlier move", async () => {
    const accounts = twoAccounts(OLD, {
      "moved.json": '{"version":1,"to":"old@example.com","at":1}',
    });
    await switchAccount(deps(accounts));
    expect(accounts.fresh.names()).not.toContain("moved.json");
  });

  it("drops the new account when something fails before the switch", async () => {
    const accounts = twoAccounts(OLD);
    accounts.fresh.store.listAll.mockRejectedValueOnce(new Error("offline"));
    const d = deps(accounts);
    await expect(switchAccount(d)).rejects.toThrow("offline");
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(d.commit).not.toHaveBeenCalled();
  });

  it("takes everything back when the new account cannot be saved", async () => {
    const accounts = twoAccounts(OLD, TABLET);
    const before = {
      "readmax.sync.registers": "{}",
      "readmax.books.direction": "receive",
    };
    const storage = memoryStorage(before);
    const d = deps(accounts, {
      storage,
      commit: vi.fn(async () => {
        throw new Error("Credential Manager");
      }),
    });
    await expect(switchAccount(d)).rejects.toThrow("Credential Manager");
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(accounts.old.names()).not.toContain("moved.json");
    expect(Object.fromEntries(storage.map)).toEqual(before);
    expect(d.setPlaces).toHaveBeenLastCalledWith(WITH_BOOKS.places);
  });

  it("leaves everything when the account picker is closed", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, {
      begin: vi.fn(async () => {
        throw new Error("Sign-in cancelled.");
      }),
    });
    await expect(switchAccount(d)).rejects.toThrow("Sign-in cancelled.");
    expect(d.commit).not.toHaveBeenCalled();
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
  });

  it("asks even when only this device kept a library there", async () => {
    const accounts = twoAccounts(OLD, { "positions-pc.json": "mine" });
    const d = deps(accounts, { choose: vi.fn(async () => null) });
    expect(await switchAccount(d)).toEqual({ kind: "cancelled" });
    expect(d.choose).toHaveBeenCalledOnce();
  });

  it.each([
    ["receive", "theirs"],
    ["send", "mine"],
  ])("offers what a device set to %s there can do", async (rule, only) => {
    const accounts = twoAccounts(OLD, {
      ...TABLET,
      "direction.json": JSON.stringify({ version: 2, devices: { pc: rule } }),
    });
    const d = deps(accounts, { choose: vi.fn(async () => null) });
    await switchAccount(d);
    expect(d.choose).toHaveBeenCalledWith(
      expect.objectContaining({ choices: [only] }),
    );
  });

  it("refuses an empty account where this device only gets", async () => {
    const accounts = twoAccounts(OLD, {
      "direction.json": '{"version":2,"devices":{"pc":"receive"}}',
    });
    const d = deps(accounts);
    await expect(switchAccount(d)).rejects.toThrow("Get only");
    expect(d.commit).not.toHaveBeenCalled();
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
  });

  it("puts an earlier marker back when the switch fails", async () => {
    const before = '{"version":1,"to":"first@example.com","at":1}';
    const accounts = twoAccounts({ ...OLD, "moved.json": before });
    const d = deps(accounts, {
      commit: vi.fn(async () => {
        throw new Error("no");
      }),
    });
    await expect(switchAccount(d)).rejects.toThrow("no");
    expect(accounts.old.body("moved.json")).toBe(before);
  });

  it("brings places to the new account with their order", async () => {
    /** A place with two groups and its books, all put in a hand order. */
    const ordered = (name: string) => {
      let places = addPlace([], name, 1);
      const id = places[0].id;
      const folders = ["A", "B"].map((path) => ({ path, books: ["x", "y"] }));
      places = addToPlace(places, id, { books: ["1", "2"], folders }, 2);
      places = orderPlaceGroups(places, id, ["B", "A"], 3);
      places = orderInPlace(places, id, null, ["2", "1"], 4);
      return orderInPlace(places, id, "A", ["y", "x"], 5);
    };
    const accounts = twoAccounts({});
    const sync = (
      token: string,
      device: string,
      own: Place[],
      storage = memoryStorage(),
    ) => {
      let after = own;
      return syncPlaces({
        token,
        device,
        storage,
        drive: {
          ...accounts.store,
          listFiles: async (t, prefix) =>
            (await accounts.store.listAll(t)).filter((f) =>
              f.name.startsWith(prefix),
            ),
        },
        apply: (remote) => (after = mergePlaces(own, ...remote)),
      }).then(() => after);
    };
    const pc = ordered("Pc place");
    const phone = ordered("Phone place");
    const storage = memoryStorage();
    await sync("old-token", "phone", phone);
    const both = await sync("old-token", "pc", pc, storage);

    await switchAccount(deps(accounts, { storage }));
    // The phone has not switched: its place comes from the copied file.
    const carried = await sync("new-token", "tablet", []);
    expect(carried).toEqual(phone);
    await sync("new-token", "pc", both, storage);
    const byName = (places: Place[]) =>
      [...places].sort((a, b) => a.name.localeCompare(b.name));
    const onNew = byName(await sync("new-token", "laptop", []));
    expect(onNew).toEqual([...pc, ...phone]);
    expect(onNew[0].order).toEqual({ "": ["2", "1"], a: ["y", "x"] });
    expect(onNew[0].folders.map((f) => f.path)).toEqual(["B", "A"]);
  });
});

describe("signing in", () => {
  it("saves this library to an empty account", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, signedOut);
    expect(await switchAccount(d)).toEqual({
      kind: "joined",
      from: null,
      to: "new@example.com",
      choice: "mine",
      why: "emptyAccount",
    });
    expect(d.begin).toHaveBeenCalledWith(null);
    // Nothing is known of another account, so none is touched.
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
    expect(accounts.fresh.names()).toEqual([]);
  });

  it("takes the account's library on an empty device, keeping none apart", async () => {
    const accounts = twoAccounts({}, TABLET);
    const storage = memoryStorage();
    const local = async () => ({ ...NOTHING, snap: { look: "dark" } });
    const d = deps(accounts, { ...signedOut, storage, local });
    expect(await switchAccount(d)).toMatchObject({
      choice: "theirs",
      why: "emptyDevice",
    });
    expect(d.choose).not.toHaveBeenCalled();
    expect(readKeptOut(storage).here.keys).toEqual([]);
  });

  it.each([
    ["a group", { snap: { "group.a": { name: "A", position: null } } }],
    ["a tier list", { snap: { "tierList.a": { name: "A", rows: [] } } }],
    ["a place", { places: addPlace([], "P", 1) }],
  ])("asks when this device only has %s", async (_what, patch) => {
    const accounts = twoAccounts({}, TABLET);
    const local = async () => ({ ...NOTHING, ...patch });
    const d = deps(accounts, { ...signedOut, local });
    await switchAccount(d);
    expect(d.choose).toHaveBeenCalledOnce();
  });

  it("goes on without a question in the account used last", async () => {
    const accounts = twoAccounts({}, TABLET);
    const storage = memoryStorage({
      "readmax.sync.joined": '{"account":"New@example.com","at":5}',
      "readmax.sync.pushed": "1",
      "readmax.books.direction": "receive",
      "readmax.sync.registers": "kept",
    });
    const d = deps(accounts, { ...signedOut, storage });
    expect(await switchAccount(d)).toEqual({
      kind: "resumed",
      to: "new@example.com",
    });
    expect(d.choose).not.toHaveBeenCalled();
    expect(d.commit).toHaveBeenCalledOnce();
    expect(storage.getItem("readmax.sync.pushed")).toBeNull();
    // Still the same account: a direction changed meanwhile must be noticed.
    expect(storage.getItem("readmax.books.direction")).toBe("receive");
    expect(storage.getItem("readmax.sync.registers")).toBe("kept");
  });

  it("stays signed out when the account cannot be read", async () => {
    const accounts = twoAccounts({}, TABLET);
    accounts.fresh.store.download.mockRejectedValue(new Error("offline"));
    const storage = memoryStorage();
    const d = deps(accounts, { ...signedOut, storage });
    await expect(switchAccount(d)).rejects.toThrow("offline");
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(d.commit).not.toHaveBeenCalled();
    expect(storage.map.size).toBe(0);
  });
});
