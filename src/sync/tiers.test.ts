// Tier lists between devices: the real snapshot, merge and change code
// (organization.ts, settingsSync.ts) over a fake Drive.
import { describe, expect, it } from "vitest";
import type { TierBook, TierList, TierRow } from "../tiers/tiers";
import { readAccountLibrary } from "./accountLibrary";
import { planJoin, type Choice } from "./join";
import { joinKept } from "./keptOut";
import {
  organizationChanges,
  organizationKnown,
  organizationSnapshot,
  type OrganizationState,
} from "./organization";
import type { Changes, Json } from "./registers";
import { syncSettings, type SettingsDeps } from "./settingsSync";
import { memoryDrive, memoryStorage } from "./testing/memoryDrive";

type Drive = ReturnType<typeof memoryDrive>;
let clock = 1000;

/** A device with `books` in its library, and its tier lists as Rust keeps
 *  them (store/tiers.rs). `old`: a Readmax from before tier lists. */
function device(
  drive: Drive,
  name: string,
  books: string[],
  {
    old = false,
    storage = memoryStorage(),
  }: { old?: boolean; storage?: ReturnType<typeof memoryStorage> } = {},
) {
  const hashes = [...books];
  const lists = new Map<string, TierList>();
  const ranked = new Map<string, TierBook>();
  const at = (list: string, hash: string) => `${list}/${hash}`;
  const state = (): OrganizationState => ({
    library: name,
    hashes: [...hashes],
    groups: [],
    members: [],
    tags: [],
    titles: [],
    readMarks: [],
    favourites: [],
    tierLists: old ? [] : [...lists.values()],
    tierBooks: old ? [] : [...ranked.values()],
  });
  const dropList = (id: string) => {
    lists.delete(id);
    for (const [key, b] of ranked) if (b.list === id) ranked.delete(key);
  };
  const settings: SettingsDeps = {
    snapshot: async () => ({
      snap: organizationSnapshot(state()),
      // An older Readmax takes a key it does not know for a setting.
      known: old ? () => true : organizationKnown(state()),
      library: name,
    }),
    apply: async (c: Changes) => {
      const changes = old ? null : organizationChanges(c);
      if (!changes) return;
      for (const l of changes.setTierLists) lists.set(l.id, l);
      for (const b of changes.setTierBooks)
        if (lists.has(b.list)) ranked.set(at(b.list, b.hash), b);
      for (const b of changes.removeTierBooks)
        ranked.delete(at(b.list, b.hash));
      for (const id of changes.removeTierLists) dropList(id);
    },
  };
  return {
    hashes,
    storage,
    settings,
    make: (id: string, title = id) =>
      lists.set(id, {
        id,
        name: title,
        rows: [
          { id: 1, name: "S", colour: 1 },
          { id: 2, name: "A", colour: 2 },
        ],
      }),
    rank: (list: string, hash: string, row: number | null, spot = 0) =>
      ranked.set(at(list, hash), {
        list,
        hash,
        row,
        spot,
        title: `Title ${hash}`,
        author: null,
      }),
    /** As `change_tier_row` in Rust: the other rows stay as they are. */
    changeRow: (list: string, id: number, to: Partial<TierRow>) => {
      const l = lists.get(list)!;
      const rows = l.rows.map((r) => (r.id === id ? { ...r, ...to } : r));
      lists.set(list, { ...l, rows });
    },
    /** A list's rows: "S1 A2", each with its colour. */
    rows: (list: string) =>
      lists
        .get(list)!
        .rows.map((r) => r.name + r.colour)
        .join(" "),
    takeOut: (list: string, hash: string) => ranked.delete(at(list, hash)),
    dropList,
    /** Each list by name with its books: "Fantasy: aa=1 bb=null". */
    shows: () =>
      [...lists.values()]
        .map((l) => {
          const own = [...ranked.values()].filter((b) => b.list === l.id);
          const books = own.map((b) => `${b.hash}=${b.row}`).sort();
          return [`${l.name}:`, ...books].join(" ");
        })
        .sort(),
    sync: () =>
      syncSettings({
        token: "t",
        device: name,
        kind: "windows",
        storage,
        settings,
        now: () => ++clock,
        drive: {
          ...drive.store,
          listFiles: async (_t: string, prefix: string) =>
            (await drive.store.listAll()).filter((f) =>
              f.name.startsWith(prefix),
            ),
        },
      }),
  };
}
type Device = ReturnType<typeof device>;

async function syncAll(...devices: Device[]) {
  for (const d of devices) await d.sync();
}

const sent = (
  drive: Drive,
  name: string,
): Record<string, { v: Json; at: number }> =>
  JSON.parse(drive.body(`settings-${name}.json`)!).registers;

/** Two devices with the list Fantasy: aa and bb, not ranked. */
async function pair() {
  const drive = memoryDrive();
  const pc = device(drive, "pc", ["aa", "bb"]);
  const phone = device(drive, "phone", ["aa", "bb"]);
  pc.make("l1", "Fantasy");
  pc.rank("l1", "aa", null, 0);
  pc.rank("l1", "bb", null, 10);
  await syncAll(pc, phone, pc);
  expect(phone.shows()).toEqual(["Fantasy: aa=null bb=null"]);
  return { drive, pc, phone };
}

describe("tier lists between two devices", () => {
  it("keeps both moves when each device ranks another book", async () => {
    const { pc, phone } = await pair();
    pc.rank("l1", "aa", 1);
    phone.rank("l1", "bb", 2);
    await syncAll(pc, phone, pc);
    for (const d of [pc, phone])
      expect(d.shows()).toEqual(["Fantasy: aa=1 bb=2"]);
  });

  it("keeps the newest move of one book", async () => {
    const { pc, phone } = await pair();
    pc.rank("l1", "aa", 1);
    await pc.sync();
    phone.rank("l1", "aa", 2);
    await syncAll(phone, pc, phone);
    // The phone stamped its move later, when it synced.
    for (const d of [pc, phone])
      expect(d.shows()).toEqual(["Fantasy: aa=2 bb=null"]);
  });

  it("keeps a rename on one device and a move on the other", async () => {
    const { pc, phone } = await pair();
    pc.make("l1", "Best of fantasy");
    phone.rank("l1", "aa", 1);
    await syncAll(pc, phone, pc);
    for (const d of [pc, phone])
      expect(d.shows()).toEqual(["Best of fantasy: aa=1 bb=null"]);
  });

  it("agrees on the newer rows when two devices change them at once", async () => {
    const { drive, pc, phone } = await pair();
    pc.changeRow("l1", 1, { name: "Loved" });
    phone.changeRow("l1", 2, { colour: 7 });
    pc.rank("l1", "aa", 1);
    phone.rank("l1", "bb", 2);
    await syncAll(pc, phone, pc);
    // The design's rule: a list's rows are one entry, and the newer one wins.
    // The phone stamped its change later, when it synced.
    for (const d of [pc, phone]) {
      expect(d.rows("l1")).toBe("S1 A7");
      expect(d.shows()).toEqual(["Fantasy: aa=1 bb=2"]);
    }
    const before = [sent(drive, "pc"), sent(drive, "phone")];
    await syncAll(phone, pc, phone);
    expect([sent(drive, "pc"), sent(drive, "phone")]).toEqual(before);
  });

  it("keeps the changes to two rows made one after the other", async () => {
    const { pc, phone } = await pair();
    pc.changeRow("l1", 1, { name: "Loved" });
    await syncAll(pc, phone);
    phone.changeRow("l1", 2, { colour: 7 });
    await syncAll(phone, pc);
    for (const d of [pc, phone]) expect(d.rows("l1")).toBe("Loved1 A7");
  });

  it("keeps a book dropped in a row that another device renames", async () => {
    const { pc, phone } = await pair();
    pc.changeRow("l1", 1, { name: "Loved", colour: 5 });
    phone.rank("l1", "aa", 1);
    await syncAll(phone, pc, phone);
    for (const d of [pc, phone]) {
      expect(d.rows("l1")).toBe("Loved5 A2");
      expect(d.shows()).toEqual(["Fantasy: aa=1 bb=null"]);
    }
  });

  it("keeps both lists when two devices make one with the same name", async () => {
    const { pc, phone } = await pair();
    pc.make("l2", "New");
    phone.make("l3", "New");
    await syncAll(pc, phone, pc);
    for (const d of [pc, phone])
      expect(d.shows()).toEqual(["Fantasy: aa=null bb=null", "New:", "New:"]);
  });

  it("takes a book out, and deletes a list with its books", async () => {
    const { pc, phone } = await pair();
    pc.takeOut("l1", "aa");
    await syncAll(pc, phone);
    expect(phone.shows()).toEqual(["Fantasy: bb=null"]);
    phone.dropList("l1");
    await syncAll(phone, pc);
    expect(pc.shows()).toEqual([]);
  });

  it("a rename after a delete elsewhere brings the list back without its books", async () => {
    const { pc, phone } = await pair();
    pc.dropList("l1");
    await pc.sync();
    phone.make("l1", "Renamed");
    await syncAll(phone, pc, phone);
    // The design's known limit; groups behave this way too.
    for (const d of [pc, phone]) expect(d.shows()).toEqual(["Renamed:"]);
  });

  it("shows a book that is not on this device, and never drops it", async () => {
    const drive = memoryDrive();
    const pc = device(drive, "pc", ["aa"]);
    const phone = device(drive, "phone", []);
    pc.make("l1", "Fantasy");
    pc.rank("l1", "aa", 1);
    await syncAll(pc, phone, pc, phone, pc);
    for (const d of [pc, phone]) expect(d.shows()).toEqual(["Fantasy: aa=1"]);
  });

  it("a book deleted from the library stays in its lists everywhere", async () => {
    const { pc, phone } = await pair();
    pc.rank("l1", "aa", 1);
    await syncAll(pc, phone);
    phone.hashes.splice(phone.hashes.indexOf("aa"), 1);
    await syncAll(phone, pc, phone);
    for (const d of [pc, phone])
      expect(d.shows()).toEqual(["Fantasy: aa=1 bb=null"]);
  });

  it("writes nothing more once every device agrees", async () => {
    const { drive, pc, phone } = await pair();
    phone.rank("l1", "aa", 1, -65_536);
    await syncAll(phone, pc, phone);
    const before = [sent(drive, "pc"), sent(drive, "phone")];
    await syncAll(pc, phone, pc);
    expect([sent(drive, "pc"), sent(drive, "phone")]).toEqual(before);
  });
});

describe("tier lists and an older Readmax", () => {
  it("passes them on, and shows them once it updates", async () => {
    const drive = memoryDrive();
    const pc = device(drive, "pc", ["aa"]);
    const old = device(drive, "tablet", ["aa"], { old: true });
    pc.make("l1", "Fantasy");
    pc.rank("l1", "aa", 1);
    await syncAll(pc, old, pc, old, pc);
    expect(pc.shows()).toEqual(["Fantasy: aa=1"]);
    // The same device and sync notes, now with a Readmax that knows them.
    const updated = device(drive, "tablet", ["aa"], { storage: old.storage });
    await syncAll(updated, pc, updated);
    for (const d of [pc, updated]) expect(d.shows()).toEqual(["Fantasy: aa=1"]);
  });

  it("passes a deleted list on too", async () => {
    const { drive, pc, phone } = await pair();
    const old = device(drive, "tablet", ["aa"], { old: true });
    await syncAll(old, pc);
    pc.dropList("l1");
    await syncAll(pc, old, phone, old, pc);
    for (const d of [pc, phone]) expect(d.shows()).toEqual([]);
  });
});

describe("tier lists when joining another account", () => {
  /** The account has the list Theirs with aa and cc; this device has Mine
   *  with aa and bb. aa is on both sides. */
  async function join(choice: Choice) {
    const drive = memoryDrive();
    const tablet = device(drive, "tablet", ["aa", "cc"]);
    tablet.make("t1", "Theirs");
    tablet.rank("t1", "aa", 1);
    tablet.rank("t1", "cc", 2);
    await tablet.sync();
    const pc = device(drive, "pc", ["aa", "bb"]);
    pc.make("m1", "Mine");
    pc.rank("m1", "aa", 2);
    pc.rank("m1", "bb", 1);
    const { snap, known } = await pc.settings.snapshot();
    const plan = planJoin({
      choice,
      hold: true,
      account: await readAccountLibrary(
        "t",
        await drive.store.listAll(),
        drive.store,
        [],
      ),
      local: { books: [], deleted: [], snap, known, places: [] },
      storage: pc.storage,
      email: "new@x.com",
      now: ++clock,
    });
    for (const [k, v] of Object.entries(plan.storage)) pc.storage.setItem(k, v);
    await syncAll(pc, tablet, pc);
    return { drive, pc, tablet };
  }
  const MINE = "Mine: aa=2 bb=1";
  const THEIRS = "Theirs: aa=1 cc=2";

  it("This device's: its lists stay, and the account's stay there", async () => {
    const { drive, pc, tablet } = await join("mine");
    expect(pc.shows()).toEqual([MINE]);
    expect(tablet.shows()).toEqual([MINE, THEIRS]);
    // A book added there later belongs to a list that stays there.
    tablet.rank("t1", "dd", 1);
    await syncAll(tablet, pc);
    expect(pc.shows()).toEqual([MINE]);
    expect(sent(drive, "tablet")["tierList.t1"].v).not.toBeNull();
    joinKept(pc.storage, "there");
    await syncAll(pc);
    expect(pc.shows()).toEqual([MINE, `${THEIRS} dd=1`]);
  });

  it("The account's: its lists arrive, and this device's stay here", async () => {
    const { drive, pc, tablet } = await join("theirs");
    expect(pc.shows()).toEqual([MINE, THEIRS]);
    expect(tablet.shows()).toEqual([THEIRS]);
    // Ranked here later, in a list the account does not have.
    pc.rank("m1", "ee", 1);
    await syncAll(pc, tablet);
    expect(tablet.shows()).toEqual([THEIRS]);
    const keys = Object.keys(sent(drive, "pc"));
    expect(keys.filter((k) => k.includes("m1"))).toEqual([]);
    joinKept(pc.storage, "here");
    await syncAll(pc, tablet);
    expect(tablet.shows()).toEqual([`${MINE} ee=1`, THEIRS]);
  });

  it("Combine keeps every list and rank", async () => {
    const { pc, tablet } = await join("combine");
    for (const d of [pc, tablet]) expect(d.shows()).toEqual([MINE, THEIRS]);
  });
});
