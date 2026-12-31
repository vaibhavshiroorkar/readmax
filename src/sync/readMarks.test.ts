// To read and Finished marks between devices: the real snapshot, merge and
// change code (organization.ts, settingsSync.ts) over a fake Drive.
import { describe, expect, it } from "vitest";
import type { ReadMark } from "../library/books";
import { readAccountLibrary } from "./accountLibrary";
import type { Direction } from "./direction";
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

/** A device with `books` in its library. `old`: a Readmax from before marks,
 *  which neither reads nor lists them. */
function device(
  drive: Drive,
  name: string,
  books: string[],
  { old = false }: { old?: boolean } = {},
) {
  const hashes = [...books];
  const marks = new Map<string, ReadMark>();
  const storage = memoryStorage();
  const state = (): OrganizationState => ({
    library: name,
    hashes: [...hashes],
    groups: [],
    members: [],
    tags: [],
    titles: [],
    favourites: [],
    tierLists: [],
    tierBooks: [],
    readMarks: old ? [] : [...marks].map(([hash, mark]) => ({ hash, mark })),
  });
  const settings: SettingsDeps = {
    snapshot: async () => ({
      snap: organizationSnapshot(state()),
      // An older Readmax takes a key it does not know for a setting.
      known: old ? () => true : organizationKnown(state()),
      library: name,
    }),
    apply: async (c: Changes) => {
      if (old) return;
      const changes = organizationChanges(c);
      for (const m of changes?.setReadMarks ?? []) marks.set(m.hash, m.mark);
      for (const h of changes?.removeReadMarks ?? []) marks.delete(h);
    },
  };
  const self = {
    hashes,
    marks,
    storage,
    settings,
    direction: undefined as Direction | undefined,
    sync: () =>
      syncSettings({
        token: "t",
        device: name,
        kind: "windows",
        storage,
        settings,
        direction: self.direction,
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
  return self;
}
type Device = ReturnType<typeof device>;

async function syncAll(...devices: Device[]) {
  for (const d of devices) await d.sync();
}

/** The mark of book "aa" on each device. */
const markOn = (...devices: Device[]) => devices.map((d) => d.marks.get("aa"));

async function pair() {
  const drive = memoryDrive();
  const pc = device(drive, "pc", ["aa"]);
  const phone = device(drive, "phone", ["aa"]);
  await syncAll(pc, phone);
  return { drive, pc, phone };
}

describe("reading marks between two devices", () => {
  it("sends a mark, a changed mark and a cleared one", async () => {
    const { pc, phone } = await pair();
    pc.marks.set("aa", "toRead");
    await syncAll(pc, phone);
    expect(markOn(phone)).toEqual(["toRead"]);
    phone.marks.set("aa", "finished");
    await syncAll(phone, pc);
    expect(markOn(pc)).toEqual(["finished"]);
    pc.marks.delete("aa");
    await syncAll(pc, phone);
    expect(markOn(pc, phone)).toEqual([undefined, undefined]);
  });

  it("keeps the newest change when both devices changed the book", async () => {
    const { pc, phone } = await pair();
    pc.marks.set("aa", "toRead");
    await pc.sync();
    phone.marks.set("aa", "finished");
    await syncAll(phone, pc);
    expect(markOn(pc, phone)).toEqual(["finished", "finished"]);
  });

  it("marks a book once it reaches the other device", async () => {
    const drive = memoryDrive();
    const pc = device(drive, "pc", ["aa"]);
    const phone = device(drive, "phone", []);
    pc.marks.set("aa", "finished");
    await syncAll(pc, phone, pc);
    expect(markOn(pc, phone)).toEqual(["finished", undefined]);
    phone.hashes.push("aa");
    await phone.sync();
    expect(markOn(phone)).toEqual(["finished"]);
  });

  it("passes through an older Readmax, which ignores it", async () => {
    const { drive, pc, phone } = await pair();
    const old = device(drive, "tablet", ["aa"], { old: true });
    pc.marks.set("aa", "toRead");
    await syncAll(pc, old, phone, old, pc);
    expect(old.marks.size).toBe(0);
    expect(markOn(pc, phone)).toEqual(["toRead", "toRead"]);
  });
});

describe("reading marks and a device's direction", () => {
  it("Send only gives its marks and takes none", async () => {
    const { pc, phone } = await pair();
    phone.direction = "send";
    pc.marks.set("aa", "toRead");
    await syncAll(pc, phone);
    expect(markOn(phone)).toEqual([undefined]);
    phone.marks.set("aa", "finished");
    await syncAll(phone, pc);
    expect(markOn(pc)).toEqual(["finished"]);
  });

  it("Get only takes marks and gives none", async () => {
    const { pc, phone } = await pair();
    phone.direction = "receive";
    phone.marks.set("aa", "finished");
    await syncAll(phone, pc);
    expect(markOn(pc)).toEqual([undefined]);
    pc.marks.set("aa", "toRead");
    await syncAll(pc, phone);
    expect(markOn(phone)).toEqual(["toRead"]);
  });
});

describe("reading marks when joining another account", () => {
  /** The account has aa as To read and cc as Finished; this device has aa
   *  as Finished and bb as To read. */
  async function join(choice: Choice) {
    const drive = memoryDrive();
    const tablet = device(drive, "tablet", ["aa", "cc"]);
    tablet.marks.set("aa", "toRead").set("cc", "finished");
    await tablet.sync();
    const pc = device(drive, "pc", ["aa", "bb", "cc"]);
    pc.marks.set("aa", "finished").set("bb", "toRead");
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
    const registers = (): Record<string, { v: Json }> =>
      JSON.parse(drive.body("settings-pc.json")!).registers;
    return { pc, tablet, registers };
  }

  it("This device's marks win, and the account's others stay there", async () => {
    const { pc, tablet } = await join("mine");
    expect(markOn(pc, tablet)).toEqual(["finished", "finished"]);
    expect(pc.marks.get("cc")).toBeUndefined();
    expect(tablet.marks.get("cc")).toBe("finished");
  });

  it("The account's marks win, and this device's others stay here", async () => {
    const { pc, tablet, registers } = await join("theirs");
    expect(markOn(pc, tablet)).toEqual(["toRead", "toRead"]);
    expect(pc.marks.get("bb")).toBe("toRead");
    expect(registers()).not.toHaveProperty(["readMark.bb"]);
    joinKept(pc.storage, "here");
    await pc.sync();
    expect(registers()).toHaveProperty(["readMark.bb"]);
  });

  it("Combine keeps every marked book marked", async () => {
    const { pc } = await join("combine");
    expect([...pc.marks.keys()].sort()).toEqual(["aa", "bb", "cc"]);
  });
});
