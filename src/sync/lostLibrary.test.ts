// The library database and the sync notes in localStorage can be lost apart.
// A library that is gone must not read as the user deleting groups on every
// device (found 2026-12-24).
import { describe, expect, it, vi } from "vitest";
import type { DriveFile } from "./drive";
import {
  organizationChanges,
  organizationKnown,
  organizationSnapshot,
  type OrganizationState,
} from "./organization";
import { isPrefKey } from "./prefs";
import type { Snapshot } from "./registers";
import { LIBRARY_KEY, syncSettings } from "./settingsSync";

type Library = Omit<OrganizationState, "library">;

const EMPTY: Library = {
  hashes: [],
  groups: [],
  members: [],
  tags: [],
  titles: [],
  readMarks: [],
  favourites: [],
  tierLists: [],
  tierBooks: [],
};
const FULL: Library = {
  hashes: ["aa"],
  groups: [{ name: "Fiction", position: 1 }],
  members: [{ group: "fiction", hash: "aa" }],
  tags: [{ hash: "aa", tag: "later" }],
  titles: [{ hash: "aa", title: "Mine" }],
  readMarks: [{ hash: "aa", mark: "toRead" }],
  favourites: ["aa"],
  tierLists: [
    { id: "l1", name: "Fantasy", rows: [{ id: 1, name: "S", colour: 1 }] },
  ],
  tierBooks: [
    { list: "l1", hash: "aa", row: 1, spot: 0, title: "Dune", author: null },
  ],
};

/** A Drive app-data folder in memory. */
function fakeDrive() {
  const files = new Map<string, { body: string; time: number }>();
  let clock = 0;
  const put = async (name: string, body: string) => {
    files.set(name, { body, time: ++clock });
    return name;
  };
  return {
    listFiles: async (): Promise<DriveFile[]> =>
      [...files].map(([name, f]) => ({
        id: name,
        name,
        modifiedTime: `t${f.time}`,
      })),
    download: async (_t: string, id: string) => files.get(id)!.body,
    create: (_t: string, name: string, body: string) => put(name, body),
    update: async (_t: string, id: string, body: string) =>
      void (await put(id, body)),
    sentBy: (device: string) =>
      JSON.parse(files.get(`settings-${device}.json`)!.body) as {
        registers: Record<string, { v: unknown }>;
      },
  };
}

let clock = 1000;

/** One device: its library as Rust keeps it, its settings, its sync notes. */
function device(drive: ReturnType<typeof fakeDrive>, name: string) {
  const notes = new Map<string, string>();
  const self = {
    notes,
    id: `${name}-1`,
    library: structuredClone(EMPTY),
    prefs: {} as Snapshot,
    /** A new or older database file, with its own id, under the old notes. */
    replaceLibrary(library: Library) {
      self.id += "+";
      self.library = structuredClone(library);
    },
    groups: () => self.library.groups.map((g) => g.name),
    sync: () =>
      syncSettings({
        token: "token",
        drive,
        device: name,
        kind: "windows",
        storage: {
          getItem: (k) => notes.get(k) ?? null,
          setItem: (k, v) => void notes.set(k, v),
        },
        now: () => ++clock,
        settings: {
          snapshot: async () => {
            const state = { ...self.library, library: self.id };
            return {
              snap: { ...self.prefs, ...organizationSnapshot(state) },
              known: organizationKnown(state),
              library: self.id,
            };
          },
          apply: async (c) => {
            for (const [k, v] of Object.entries(c.set))
              if (isPrefKey(k)) self.prefs[k] = v;
            for (const k of c.remove) if (isPrefKey(k)) delete self.prefs[k];
            const o = organizationChanges(c);
            if (!o) return;
            const l = self.library;
            const added = o.groups.map((g) => g.name.toLowerCase());
            l.groups = l.groups
              .filter((g) => !added.includes(g.name.toLowerCase()))
              .concat(o.groups)
              .filter((g) => !o.removeGroups.includes(g.name.toLowerCase()));
            const is = (a: object) => (b: object) =>
              JSON.stringify(a) === JSON.stringify(b);
            l.members = l.members
              .concat(o.addMembers)
              .filter((m) => !o.removeMembers.some(is(m)))
              .filter((m) => !o.removeGroups.includes(m.group));
            l.tags = l.tags
              .concat(o.addTags)
              .filter((t) => !o.removeTags.some(is(t)));
            l.titles = l.titles
              .filter((t) => !o.setTitles.some((s) => s.hash === t.hash))
              .concat(o.setTitles)
              .filter((t) => !o.removeTitles.includes(t.hash));
            l.readMarks = l.readMarks
              .filter((m) => !o.setReadMarks.some((s) => s.hash === m.hash))
              .concat(o.setReadMarks)
              .filter((m) => !o.removeReadMarks.includes(m.hash));
            l.favourites = [
              ...new Set(l.favourites.concat(o.addFavourites)),
            ].filter((h) => !o.removeFavourites.includes(h));
            l.tierLists = l.tierLists
              .filter((t) => !o.setTierLists.some((s) => s.id === t.id))
              .concat(o.setTierLists)
              .filter((t) => !o.removeTierLists.includes(t.id));
            const at = (b: { list: string; hash: string }) => b.list + b.hash;
            l.tierBooks = l.tierBooks
              .filter((b) => !o.setTierBooks.some((s) => at(s) === at(b)))
              .concat(o.setTierBooks)
              .filter((b) => !o.removeTierBooks.some((r) => at(r) === at(b)))
              .filter((b) => l.tierLists.some((t) => t.id === b.list));
          },
        },
      }),
  };
  return self;
}

/** Two devices with the same library, in sync. */
async function pair() {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const drive = fakeDrive();
  const pc = device(drive, "pc");
  const phone = device(drive, "phone");
  pc.library = structuredClone(FULL);
  pc.prefs = { look: "dark", "library.order.all": ["aa"] };
  phone.library.hashes = ["aa"];
  await pc.sync();
  await phone.sync();
  expect(phone.library).toEqual(FULL);
  const both = async () => {
    await pc.sync();
    await phone.sync();
    await pc.sync();
  };
  return { drive, pc, phone, both };
}

describe("a library lost while the sync notes stay", () => {
  it("sends no group as deleted, and gets its groups back", async () => {
    const { drive, pc, phone, both } = await pair();
    pc.replaceLibrary(EMPTY);
    await both();
    const sent = Object.values(drive.sentBy("pc").registers);
    expect(sent.filter((r) => r.v === null)).toEqual([]);
    expect(phone.library).toEqual(FULL);
    expect(pc.groups()).toEqual(["Fiction"]);
  });

  it("removes no heart on another device, even with every book back", async () => {
    const { drive, pc, phone, both } = await pair();
    pc.replaceLibrary({ ...EMPTY, hashes: ["aa"] });
    await both();
    expect(drive.sentBy("pc").registers["favourite.aa"].v).toBe(true);
    expect(phone.library.favourites).toEqual(["aa"]);
    expect(pc.library.favourites).toEqual(["aa"]);
  });

  it("deletes no tier list anywhere, and gets its own back", async () => {
    const { drive, pc, phone, both } = await pair();
    pc.replaceLibrary(EMPTY);
    await both();
    const sent = drive.sentBy("pc").registers;
    expect(sent["tierList.l1"].v).not.toBeNull();
    expect(sent["tierBook.l1|aa"].v).not.toBeNull();
    for (const d of [pc, phone]) {
      expect(d.library.tierLists).toEqual(FULL.tierLists);
      expect(d.library.tierBooks).toEqual(FULL.tierBooks);
    }
  });

  it("keeps tags, titles, marks and groups of books that a scan found again", async () => {
    const { pc, phone, both } = await pair();
    pc.replaceLibrary({ ...EMPTY, hashes: ["aa"] });
    await both();
    expect(phone.library).toEqual(FULL);
    expect(pc.library).toEqual(FULL);
  });

  it("an older copy restored with a new id takes the newer names and order", async () => {
    const { pc, phone, both } = await pair();
    const old = structuredClone(pc.library);
    pc.library.groups = [
      { name: "Fiction", position: 5 },
      { name: "New", position: 2 },
    ];
    pc.library.titles = [{ hash: "aa", title: "Newer" }];
    await both();
    pc.replaceLibrary(old);
    await both();
    for (const d of [pc, phone]) {
      expect(d.library.groups).toHaveLength(2);
      expect(d.library.groups).toContainEqual({ name: "Fiction", position: 5 });
      expect(d.library.titles).toEqual([{ hash: "aa", title: "Newer" }]);
    }
  });

  it("keeps a group made in the new library under a deleted name", async () => {
    const { pc, phone, both } = await pair();
    pc.library.groups = [];
    pc.library.members = [];
    await both();
    expect(phone.groups()).toEqual([]);
    pc.replaceLibrary({ ...EMPTY, groups: [{ name: "Fiction", position: 3 }] });
    await both();
    expect(pc.groups()).toEqual(["Fiction"]);
    expect(phone.groups()).toEqual(["Fiction"]);
  });

  it("still sends a setting changed since the last sync", async () => {
    const { pc, phone, both } = await pair();
    pc.replaceLibrary(EMPTY);
    pc.prefs.look = "light";
    delete pc.prefs["library.order.all"];
    await both();
    expect(phone.prefs).toEqual({ look: "light" });
  });

  it("sends a group deleted after it recovered", async () => {
    const { pc, phone, both } = await pair();
    pc.replaceLibrary(EMPTY);
    await both();
    pc.library.groups = [];
    await both();
    expect(phone.groups()).toEqual([]);
  });
});

describe("the same library", () => {
  it("still sends a deleted group", async () => {
    const { pc, phone, both } = await pair();
    pc.library.groups = [];
    pc.library.members = [];
    await both();
    expect(phone.groups()).toEqual([]);
    expect(pc.groups()).toEqual([]);
  });

  it("the first sync after an update neither loses nor repeats a group", async () => {
    const { pc, phone, both } = await pair();
    pc.notes.delete(LIBRARY_KEY);
    phone.notes.delete(LIBRARY_KEY);
    await both();
    expect(pc.library).toEqual(FULL);
    expect(phone.library).toEqual(FULL);
    expect(pc.notes.get(LIBRARY_KEY)).toBe(pc.id);
  });

  it("a group deleted just before the update still goes everywhere", async () => {
    const { pc, phone, both } = await pair();
    pc.notes.delete(LIBRARY_KEY);
    pc.library.groups = [];
    await both();
    expect(phone.groups()).toEqual([]);
  });

  it("keeps the library id out of the file other devices read", async () => {
    const { drive, pc } = await pair();
    const file = drive.sentBy("pc");
    expect(Object.keys(file).sort()).toEqual([
      "device",
      "kind",
      "registers",
      "version",
    ]);
    expect(JSON.stringify(file)).not.toContain(pc.id);
  });
});
