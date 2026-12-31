// Favourites between devices: the real snapshot, merge and change code
// (organization.ts, settingsSync.ts) over a fake Drive.
import { describe, expect, it } from "vitest";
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

/** A device with `books` in its library. `old`: a Readmax from before
 *  favourites, which neither reads nor lists them. */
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
  const hearts = new Set<string>();
  const state = (): OrganizationState => ({
    library: name,
    hashes: [...hashes],
    groups: [],
    members: [],
    tags: [],
    titles: [],
    readMarks: [],
    favourites: old ? [] : [...hearts],
    tierLists: [],
    tierBooks: [],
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
      for (const h of changes?.addFavourites ?? []) hearts.add(h);
      for (const h of changes?.removeFavourites ?? []) hearts.delete(h);
    },
  };
  const self = {
    hashes,
    hearts,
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

/** The favourites on each device. */
const heartsOn = (...devices: Device[]) =>
  devices.map((d) => [...d.hearts].sort());

async function pair() {
  const drive = memoryDrive();
  const pc = device(drive, "pc", ["aa", "bb"]);
  const phone = device(drive, "phone", ["aa", "bb"]);
  await syncAll(pc, phone);
  return { drive, pc, phone };
}

describe("favourites between two devices", () => {
  it("sends a heart and its removal", async () => {
    const { pc, phone } = await pair();
    pc.hearts.add("aa");
    await syncAll(pc, phone);
    expect(heartsOn(phone)).toEqual([["aa"]]);
    phone.hearts.delete("aa");
    await syncAll(phone, pc);
    expect(heartsOn(pc, phone)).toEqual([[], []]);
  });

  it("keeps both hearts when each device adds another book", async () => {
    const { pc, phone } = await pair();
    pc.hearts.add("aa");
    phone.hearts.add("bb");
    await syncAll(pc, phone, pc);
    expect(heartsOn(pc, phone)).toEqual([
      ["aa", "bb"],
      ["aa", "bb"],
    ]);
  });

  it("keeps the newest change to one book", async () => {
    const { pc, phone } = await pair();
    pc.hearts.add("aa");
    await syncAll(pc, phone);
    // Off on the PC, then off and on again on the phone, before they meet.
    pc.hearts.delete("aa");
    await pc.sync();
    phone.hearts.delete("aa");
    phone.direction = "send";
    await phone.sync();
    phone.hearts.add("aa");
    await phone.sync();
    phone.direction = undefined;
    await syncAll(pc, phone);
    expect(heartsOn(pc, phone)).toEqual([["aa"], ["aa"]]);
  });

  it("gives a book its heart once it reaches the other device", async () => {
    const drive = memoryDrive();
    const pc = device(drive, "pc", ["aa"]);
    const phone = device(drive, "phone", []);
    pc.hearts.add("aa");
    await syncAll(pc, phone, pc);
    expect(heartsOn(pc, phone)).toEqual([["aa"], []]);
    phone.hashes.push("aa");
    await phone.sync();
    expect(heartsOn(phone)).toEqual([["aa"]]);
  });

  it("a book deleted on one device keeps its heart on the other", async () => {
    const { pc, phone } = await pair();
    pc.hearts.add("aa");
    await syncAll(pc, phone);
    phone.hashes.splice(phone.hashes.indexOf("aa"), 1);
    phone.hearts.delete("aa");
    await syncAll(phone, pc);
    expect(heartsOn(pc)).toEqual([["aa"]]);
  });

  it("passes through an older Readmax, and shows once that one updates", async () => {
    const drive = memoryDrive();
    const pc = device(drive, "pc", ["aa"]);
    const old = device(drive, "tablet", ["aa"], { old: true });
    pc.hearts.add("aa");
    await syncAll(pc, old, pc, old, pc);
    expect(heartsOn(pc, old)).toEqual([["aa"], []]);
    // The same device and sync notes, now with a Readmax that knows hearts.
    const updated = device(drive, "tablet", ["aa"], { storage: old.storage });
    await syncAll(updated, pc, updated);
    expect(heartsOn(pc, updated)).toEqual([["aa"], ["aa"]]);
  });

  it("an older Readmax passes a removed heart on too", async () => {
    const { drive, pc, phone } = await pair();
    const old = device(drive, "tablet", ["aa"], { old: true });
    pc.hearts.add("aa");
    await syncAll(pc, old, phone);
    pc.hearts.delete("aa");
    await syncAll(pc, old, phone, old, pc);
    expect(heartsOn(pc, phone)).toEqual([[], []]);
  });
});

describe("favourites when joining another account", () => {
  /** The account has a heart on aa and cc; this device has one on bb, and
   *  all three books. */
  async function join(choice: Choice) {
    const drive = memoryDrive();
    const tablet = device(drive, "tablet", ["aa", "cc"]);
    tablet.hearts.add("aa").add("cc");
    await tablet.sync();
    const pc = device(drive, "pc", ["aa", "bb", "cc"]);
    pc.hearts.add("bb");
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

  it("This device's: its hearts stay, and the account's stay there", async () => {
    const { pc, tablet, registers } = await join("mine");
    expect(heartsOn(pc, tablet)).toEqual([["bb"], ["aa", "cc"]]);
    expect(registers()).toHaveProperty(["favourite.bb"]);
  });

  it("The account's: its hearts arrive, and this device's stay here", async () => {
    const { pc, tablet, registers } = await join("theirs");
    expect(heartsOn(pc, tablet)).toEqual([
      ["aa", "bb", "cc"],
      ["aa", "cc"],
    ]);
    expect(registers()).not.toHaveProperty(["favourite.bb"]);
    joinKept(pc.storage, "here");
    await pc.sync();
    expect(registers()).toHaveProperty(["favourite.bb"]);
  });

  it("Combine keeps every heart", async () => {
    const { pc } = await join("combine");
    expect(heartsOn(pc)).toEqual([["aa", "bb", "cc"]]);
  });
});
