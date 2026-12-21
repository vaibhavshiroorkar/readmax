import { describe, expect, it, vi } from "vitest";
import {
  addPlace,
  addToPlace,
  mergePlaces,
  orderInPlace,
  orderPlaceGroups,
  type Place,
} from "../library/places";
import type { DriveFile } from "./drive";
import { syncPlaces } from "./placesSync";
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

type Stored = DriveFile & { body: string };

/** One account's app-data folder, in memory. */
function memoryDrive(initial: Record<string, string> = {}) {
  const files = new Map<string, Stored>();
  let tick = 0;
  const add = (name: string, body: string) => {
    const id = `${name}#${++tick}`;
    files.set(id, {
      id,
      name,
      body,
      modifiedTime: new Date(tick).toISOString(),
    });
    return id;
  };
  for (const [name, body] of Object.entries(initial)) add(name, body);
  return {
    files,
    names: () => [...files.values()].map((f) => f.name).sort(),
    body: (name: string) =>
      [...files.values()].find((f) => f.name === name)?.body,
    store: {
      listAll: vi.fn(async () =>
        [...files.values()].map(({ id, name, modifiedTime }) => ({
          id,
          name,
          modifiedTime,
        })),
      ),
      download: vi.fn(async (_t: string, id: string) => files.get(id)!.body),
      create: vi.fn(async (_t: string, name: string, body: string) =>
        add(name, body),
      ),
      update: vi.fn(async (_t: string, id: string, body: string) => {
        files.set(id, { ...files.get(id)!, body });
      }),
      remove: vi.fn(async (_t: string, id: string) => {
        files.delete(id);
      }),
    },
  };
}

/** Two accounts behind one store: the token says which one a call uses. */
function twoAccounts(
  oldFiles: Record<string, string>,
  newFiles: Record<string, string> = {},
) {
  const old = memoryDrive(oldFiles);
  const fresh = memoryDrive(newFiles);
  const pick = (t: string) => (t === "old-token" ? old : fresh).store;
  const store = {
    listAll: (t: string) => pick(t).listAll(),
    download: (t: string, id: string) => pick(t).download(t, id),
    create: (t: string, n: string, b: string) => pick(t).create(t, n, b),
    update: (t: string, id: string, b: string) => pick(t).update(t, id, b),
    remove: (t: string, id: string) => pick(t).remove(t, id),
  };
  return { old, fresh, store };
}

function memoryStorage(values: Record<string, string> = {}) {
  const map = new Map(Object.entries(values));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

function deps(
  accounts: ReturnType<typeof twoAccounts>,
  patch: Partial<SwitchDeps> = {},
): SwitchDeps & {
  begin: ReturnType<typeof vi.fn>;
  commit: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
} {
  const base = {
    store: accounts.store,
    device: "pc",
    storage: memoryStorage(),
    now: () => 1000,
    oldToken: async () => "old-token",
    whoAmI: async (t: string) =>
      t === "old-token" ? "old@example.com" : "new@example.com",
    begin: vi.fn(async () => "new-token"),
    commit: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    confirmMerge: vi.fn(async () => true),
  };
  return { ...base, ...patch } as never;
}

const OLD = {
  "positions-pc.json": "pc positions",
  "settings-pc.json": "pc settings",
  "positions-phone.json": "phone positions",
  "library-phone.json": "phone library",
  "places-phone.json": "phone places",
  "settings-phone.json": "phone settings",
  "device-phone.json": "phone name",
  "names.json": "names",
  "direction.json": '{"version":1,"main":"pc"}',
};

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
      "direction.json",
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
    const result = await switchAccount(d);
    expect(result).toEqual({
      kind: "switched",
      from: "old@example.com",
      to: "new@example.com",
      merged: false,
    });
    expect(d.confirmMerge).not.toHaveBeenCalled();
    expect(d.commit).toHaveBeenCalledOnce();
    expect(d.cancel).not.toHaveBeenCalled();
    // The phone's files came along; this device's own come from its sync.
    expect(accounts.fresh.names()).toEqual([
      "device-phone.json",
      "direction.json",
      "library-phone.json",
      "names.json",
      "places-phone.json",
      "positions-phone.json",
      "settings-phone.json",
    ]);
    expect(accounts.fresh.body("library-phone.json")).toBe("phone library");
    // The old account keeps everything, plus a pointer to the new one.
    expect(parseMoved(accounts.old.body("moved.json")!)).toEqual({
      to: "new@example.com",
      at: 1000,
    });
    expect(accounts.old.names()).toHaveLength(Object.keys(OLD).length + 1);
  });

  it("clears the caches once the new account is in use", async () => {
    const accounts = twoAccounts(OLD);
    const storage = memoryStorage({ "readmax.sync.pushed": "1" });
    await switchAccount(deps(accounts, { storage }));
    expect(storage.getItem("readmax.sync.pushed")).toBeNull();
  });

  it("asks before merging into a library, and keeps that account's files", async () => {
    const accounts = twoAccounts(OLD, {
      "library-tablet.json": "tablet library",
      "names.json": "new names",
    });
    const d = deps(accounts);
    const result = await switchAccount(d);
    expect(d.confirmMerge).toHaveBeenCalledWith("new@example.com", 1);
    expect(result).toMatchObject({ kind: "switched", merged: true });
    expect(accounts.fresh.body("names.json")).toBe("new names");
    expect(accounts.fresh.body("library-tablet.json")).toBe("tablet library");
    expect(accounts.fresh.body("library-phone.json")).toBe("phone library");
  });

  it("changes nothing in either account when the merge is refused", async () => {
    const accounts = twoAccounts(OLD, { "library-tablet.json": "t" });
    const storage = memoryStorage({ "readmax.sync.pushed": "1" });
    const d = deps(accounts, {
      storage,
      confirmMerge: vi.fn(async () => false),
    });
    expect(await switchAccount(d)).toEqual({ kind: "cancelled" });
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(d.commit).not.toHaveBeenCalled();
    expect(accounts.old.names()).toEqual(Object.keys(OLD).sort());
    expect(accounts.fresh.names()).toEqual(["library-tablet.json"]);
    expect(storage.getItem("readmax.sync.pushed")).toBe("1");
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

  it("takes the marker back when the new account cannot be saved", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, {
      commit: vi.fn(async () => {
        throw new Error("Credential Manager");
      }),
    });
    await expect(switchAccount(d)).rejects.toThrow("Credential Manager");
    expect(d.cancel).toHaveBeenCalledOnce();
    expect(accounts.old.names()).not.toContain("moved.json");
  });

  it("does nothing when this device is signed out", async () => {
    const accounts = twoAccounts(OLD);
    const d = deps(accounts, { oldToken: async () => null });
    expect(await switchAccount(d)).toEqual({ kind: "signedOut" });
    expect(d.begin).not.toHaveBeenCalled();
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
    const d = deps(accounts, { confirmMerge: vi.fn(async () => false) });
    expect(await switchAccount(d)).toEqual({ kind: "cancelled" });
    expect(d.confirmMerge).toHaveBeenCalledWith("new@example.com", 1);
  });

  it("leaves a rule behind that would stop this device from sending", async () => {
    const accounts = twoAccounts({
      ...OLD,
      "direction.json": '{"version":1,"main":"phone"}',
    });
    await switchAccount(deps(accounts));
    expect(accounts.fresh.names()).not.toContain("direction.json");
  });

  it("does not make this device the main one of a library it joins", async () => {
    const accounts = twoAccounts(OLD, { "library-tablet.json": "tablet" });
    await switchAccount(deps(accounts));
    expect(accounts.fresh.names()).not.toContain("direction.json");
  });

  it("refuses an account that only takes changes from another device", async () => {
    const files = {
      "library-tablet.json": "tablet",
      "direction.json": '{"version":1,"main":"tablet"}',
    };
    const accounts = twoAccounts(OLD, files);
    const d = deps(accounts);
    await expect(switchAccount(d)).rejects.toThrow("main device");
    expect(d.commit).not.toHaveBeenCalled();
    expect(accounts.fresh.names()).toEqual(Object.keys(files).sort());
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
