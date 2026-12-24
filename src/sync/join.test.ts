import { describe, expect, it } from "vitest";
import { mergePlaces, type Place } from "../library/places";
import { readAccountLibrary } from "./accountLibrary";
import type { DriveBook, LocalBook } from "./books/plan";
import { planJoin, type Choice, type LocalLibrary } from "./join";
import { joinKept, readKeptOut } from "./keptOut";
import { syncPlaces } from "./placesSync";
import type { Registers, Snapshot } from "./registers";
import { buildSettingsFile } from "./settingsFile";
import { syncSettings } from "./settingsSync";
import { memoryDrive, memoryStorage } from "./testing/memoryDrive";

const NOW = 1000;
const place = (id: string, patch: Partial<Place> = {}): Place => ({
  id,
  name: id,
  groups: [],
  books: [],
  folders: [],
  order: {},
  createdAt: 1,
  updatedAt: 1,
  deleted: false,
  ...patch,
});
const localBook = (hash: string): LocalBook => ({
  hash,
  title: hash,
  author: null,
  format: "epub",
  size: 1,
  name: `${hash}.epub`,
  addedAt: 5,
});
const copy = (hash: string): DriveBook => ({
  id: `f-${hash}`,
  hash,
  name: hash,
  size: 1,
  md5: "",
  trashed: false,
  createdTime: "2026",
  folder: "folder",
});
const present = (hash: string, at = 5) => ({ hash, at, deleted: false });
const deleted = (hash: string, at: number) => ({ hash, at, deleted: true });
const reg = (values: Snapshot, at = 10): Registers =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v, at }]));

/** An account as a tablet left it. */
function tabletAccount(t: {
  books?: { hash: string; at: number; deleted: boolean }[];
  registers?: Registers;
  places?: Place[];
}) {
  return memoryDrive({
    "library-tablet.json": JSON.stringify({
      version: 1,
      device: "tablet",
      books: t.books ?? [],
    }),
    "settings-tablet.json": buildSettingsFile(
      "tablet",
      "android",
      t.registers ?? {},
    ),
    "places-tablet.json": JSON.stringify({
      version: 1,
      device: "tablet",
      places: t.places ?? [],
    }),
  });
}

/** This device: its settings and groups, its places and its storage. */
function device(values: Snapshot, places: Place[] = []) {
  const storage = memoryStorage();
  const self = { values: { ...values }, places, storage };
  return self;
}
type Device = ReturnType<typeof device>;
type Account = ReturnType<typeof memoryDrive>;

async function join(
  pc: Device,
  account: Account,
  choice: Choice,
  more: Partial<LocalLibrary> & { copies?: DriveBook[]; hold?: boolean } = {},
) {
  const { copies = [], hold = true, ...local } = more;
  const files = await account.store.listAll();
  const plan = planJoin({
    choice,
    hold,
    account: await readAccountLibrary("t", files, account.store, copies),
    local: {
      books: [],
      deleted: [],
      snap: pc.values,
      known: () => true,
      places: pc.places,
      ...local,
    },
    storage: pc.storage,
    email: "new@x.com",
    now: NOW,
  });
  for (const [k, v] of Object.entries(plan.storage)) pc.storage.setItem(k, v);
  pc.places = plan.places;
  return plan;
}

async function sync(pc: Device, account: Account, name = "pc", now = 2000) {
  const drive = {
    ...account.store,
    listFiles: async (_t: string, prefix: string) =>
      (await account.store.listAll()).filter((f) => f.name.startsWith(prefix)),
  };
  const shared = { token: "t", device: name, storage: pc.storage, drive };
  await syncPlaces({
    ...shared,
    apply: (remote) => (pc.places = mergePlaces(pc.places, ...remote)),
  });
  await syncSettings({
    ...shared,
    kind: "windows",
    now: () => now,
    settings: {
      snapshot: async () => ({
        snap: { ...pc.values },
        known: () => true,
        library: "lib",
      }),
      apply: async (c) => {
        Object.assign(pc.values, c.set);
        for (const key of c.remove) delete pc.values[key];
      },
    },
  });
}

/** What a device that joins the account later finds there. */
async function newcomer(account: Account) {
  const laptop = device({});
  await sync(laptop, account, "laptop", 3000);
  const names = laptop.places.filter((p) => !p.deleted).map((p) => p.id);
  return { values: laptop.values, places: names.sort() };
}
const live = (pc: Device) =>
  pc.places
    .filter((p) => !p.deleted)
    .map((p) => p.id)
    .sort();
const MANGA = { name: "Manga", position: null };
const SCIFI = { name: "SciFi", position: null };

describe("settings, groups and places after a join", () => {
  const start = async (choice: Choice) => {
    const pc = device({ look: "dark", "group.manga": MANGA }, [place("mine")]);
    const account = tabletAccount({
      registers: reg({ look: "light", "group.scifi": SCIFI }),
      places: [place("theirs")],
    });
    await join(pc, account, choice);
    await sync(pc, account);
    await sync(pc, account);
    return { pc, account, there: await newcomer(account) };
  };

  it("Combine puts both sides on both", async () => {
    const { pc, there } = await start("combine");
    expect(pc.values).toMatchObject({
      "group.manga": MANGA,
      "group.scifi": SCIFI,
    });
    expect(live(pc)).toEqual(["mine", "theirs"]);
    expect(there.values).toMatchObject(pc.values);
    expect(there.places).toEqual(["mine", "theirs"]);
  });

  it("This device's sends its own and leaves the account's others there", async () => {
    const { pc, there } = await start("mine");
    expect(pc.values).toEqual({ look: "dark", "group.manga": MANGA });
    expect(live(pc)).toEqual(["mine"]);
    expect(there.values).toEqual({
      look: "dark",
      "group.manga": MANGA,
      "group.scifi": SCIFI,
    });
    expect(there.places).toEqual(["mine", "theirs"]);
  });

  it("The account's comes here and this device's others stay unsent", async () => {
    const { pc, there } = await start("theirs");
    expect(pc.values).toEqual({
      look: "light",
      "group.manga": MANGA,
      "group.scifi": SCIFI,
    });
    expect(live(pc)).toEqual(["mine", "theirs"]);
    expect(there.values).toEqual({ look: "light", "group.scifi": SCIFI });
    expect(there.places).toEqual(["theirs"]);
  });

  it("sends what stayed here once the user asks", async () => {
    const { pc, account } = await start("theirs");
    joinKept(pc.storage, "here");
    await sync(pc, account);
    const there = await newcomer(account);
    expect(there.values).toHaveProperty(["group.manga"]);
    expect(there.places).toEqual(["mine", "theirs"]);
  });

  it("fetches what stayed there once the user asks", async () => {
    const { pc, account } = await start("mine");
    joinKept(pc.storage, "there");
    await sync(pc, account);
    expect(pc.values).toHaveProperty(["group.scifi"]);
    expect(live(pc)).toEqual(["mine", "theirs"]);
  });

  it("keeps a new book in a kept-out group unsent too", async () => {
    const { pc, account } = await start("theirs");
    pc.values["member.manga|abc"] = true;
    await sync(pc, account, "pc", 2500);
    const there = await newcomer(account);
    expect(there.values).not.toHaveProperty(["member.manga|abc"]);
  });

  it("syncs a setting changed after the join, both ways", async () => {
    const { pc, account } = await start("theirs");
    pc.values.look = "sepia";
    await sync(pc, account, "pc", 2500);
    expect((await newcomer(account)).values.look).toBe("sepia");
  });
});

describe("deletes from before the join", () => {
  it.each<Choice>(["combine", "mine", "theirs"])(
    "made here do not reach the account (%s)",
    async (choice) => {
      const pc = device({ "group.scifi": SCIFI }, [
        place("theirs", { updatedAt: 500, deleted: true }),
      ]);
      // Synced under the old account, then the group was deleted.
      pc.storage.setItem(
        "readmax.sync.registers",
        JSON.stringify(reg({ "group.manga": null }, 500)),
      );
      pc.storage.setItem("readmax.sync.seen", '{"group.scifi":1}');
      const account = tabletAccount({
        registers: reg({ "group.manga": MANGA }),
        places: [place("theirs")],
      });
      await join(pc, account, choice);
      await sync(pc, account);
      const there = await newcomer(account);
      expect(there.values).toHaveProperty(["group.manga"]);
      expect(there.places).toEqual(["theirs"]);
    },
  );

  it.each<Choice>(["combine", "mine", "theirs"])(
    "made in the account do not reach this device (%s)",
    async (choice) => {
      const pc = device({ "group.manga": MANGA }, [place("mine")]);
      const account = tabletAccount({
        registers: reg({ "group.manga": null }, 500),
        places: [place("mine", { updatedAt: 500, deleted: true })],
      });
      await join(pc, account, choice);
      await sync(pc, account);
      expect(pc.values).toHaveProperty(["group.manga"]);
      expect(live(pc)).toEqual(["mine"]);
    },
  );

  it("that arrive late, from a device that was offline, do not either", async () => {
    const pc = device({ "group.manga": MANGA }, [place("mine")]);
    const account = tabletAccount({});
    await join(pc, account, "combine");
    await sync(pc, account);
    await account.store.create(
      "t",
      "settings-old.json",
      buildSettingsFile("old", "android", reg({ "group.manga": null }, 900)),
    );
    await account.store.create(
      "t",
      "places-old.json",
      JSON.stringify({
        version: 1,
        places: [place("mine", { updatedAt: 900, deleted: true })],
      }),
    );
    await sync(pc, account);
    expect(pc.values).toHaveProperty(["group.manga"]);
    expect(live(pc)).toEqual(["mine"]);
  });

  it("leave a delete made after the join working", async () => {
    const pc = device({ "group.manga": MANGA });
    const account = tabletAccount({ registers: reg({ "group.manga": MANGA }) });
    await join(pc, account, "combine");
    await sync(pc, account);
    delete pc.values["group.manga"];
    await sync(pc, account, "pc", 2500);
    expect((await newcomer(account)).values).not.toHaveProperty([
      "group.manga",
    ]);
  });
});

describe("what a join notes about books", () => {
  const books = [localBook("a"), localBook("both")];
  const account = () =>
    tabletAccount({ books: [present("both"), present("t")] });

  it("keeps the account's other books there for This device's", async () => {
    const pc = device({});
    await join(pc, account(), "mine", { books });
    expect(readKeptOut(pc.storage).there.books).toEqual(["t"]);
    expect(readKeptOut(pc.storage).here.books).toEqual([]);
  });

  it("keeps this device's other books here for The account's", async () => {
    const pc = device({});
    await join(pc, account(), "theirs", { books });
    expect(readKeptOut(pc.storage).here.books).toEqual(["a"]);
    expect(readKeptOut(pc.storage).there.books).toEqual([]);
  });

  it("counts a copy that no device lists", async () => {
    const pc = device({});
    await join(pc, account(), "mine", { books, copies: [copy("loose")] });
    expect(readKeptOut(pc.storage).there.books.sort()).toEqual(["loose", "t"]);
  });

  it("keeps nothing out for Combine, nor when nothing was asked", async () => {
    const pc = device({});
    await join(pc, account(), "combine", { books });
    await join(pc, account(), "theirs", { books, hold: false });
    expect(readKeptOut(pc.storage)).toEqual({
      here: { books: [], keys: [], places: [] },
      there: { books: [], keys: [], places: [] },
    });
  });

  it("dates every book here after any delete in the account", async () => {
    const pc = device({});
    const plan = await join(
      pc,
      tabletAccount({ books: [deleted("a", 5000)] }),
      "combine",
      { books },
    );
    expect(JSON.parse(plan.storage["readmax.books.origins"])).toEqual({
      a: 5001,
      both: NOW,
    });
  });
});

describe("reading the account", () => {
  it("does not count a deleted book, or what a Get only device holds", async () => {
    const account = tabletAccount({ books: [present("a"), deleted("b", 9)] });
    await account.store.create(
      "t",
      "library-phone.json",
      JSON.stringify({ version: 1, device: "phone", books: [present("c")] }),
    );
    await account.store.create(
      "t",
      "direction.json",
      '{"version":2,"devices":{"phone":"receive"}}',
    );
    const files = await account.store.listAll();
    const lib = await readAccountLibrary("t", files, account.store, [
      copy("b"),
    ]);
    expect([...lib.books]).toEqual(["a"]);
  });

  it("refuses a file this version cannot read, rather than miss a part", async () => {
    const account = memoryDrive({ "library-x.json": '{"version":9}' });
    const files = await account.store.listAll();
    await expect(
      readAccountLibrary("t", files, account.store, []),
    ).rejects.toThrow("Update Readmax");
  });
});
