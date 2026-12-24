import { describe, expect, it, vi } from "vitest";
import type { Locator } from "../reader/engine/locator";
import {
  mergeMarks,
  newBookmark,
  removed,
  type Mark,
} from "../reader/marks/marks";
import type { Direction } from "./direction";
import { JOINED_KEY, KEPT_OUT_KEY, type KeptOut } from "./keptOut";
import { syncMarks } from "./marksSync";
import { memoryDrive, memoryStorage } from "./testing/memoryDrive";

type Drive = ReturnType<typeof memoryDrive>;

const page = (index: number): Locator => ({
  kind: "page",
  index,
  total: 100,
  fraction: index / 100,
});
const bookmark = (text: string, at = 10, hash = "book") =>
  newBookmark(hash, page(1), null, text, at);

/** One device: its marks and books, and its sync state. */
function device(
  name: string,
  drive: Drive,
  direction?: Direction,
  storage = memoryStorage(),
) {
  const self = {
    marks: [] as Mark[],
    books: ["book"],
    library: "db-1",
    direction,
    storage,
    /** The texts of the bookmarks it shows. */
    shows: () =>
      self.marks
        .filter((m) => !m.deleted && self.books.includes(m.hash))
        .map((m) => m.text)
        .sort(),
    remove(text: string, at: number) {
      self.marks = self.marks.map((m) =>
        m.text === text ? removed(m, at) : m,
      );
    },
    sync: (to = drive) =>
      syncMarks({
        token: "t",
        drive: {
          ...to.store,
          listFiles: async (_t, prefix) =>
            (await to.store.listAll()).filter((f) => f.name.startsWith(prefix)),
        },
        device: name,
        direction: self.direction,
        storage,
        state: async () => ({
          marks: self.marks,
          books: self.books,
          library: self.library,
        }),
        apply: async (marks) => {
          const before = new Map(self.marks.map((m) => [m.id, m.updatedAt]));
          self.marks = mergeMarks(self.marks, marks);
          const changed = self.marks
            .filter((m) => m.updatedAt !== before.get(m.id))
            .map((m) => m.hash);
          return [...new Set(changed)];
        },
        forgetDeleted: async () => {
          self.marks = self.marks.filter((m) => !m.deleted);
        },
      }),
  };
  return self;
}

async function pcAndPhone() {
  const drive = memoryDrive();
  const pc = device("pc", drive);
  const phone = device("phone", drive);
  pc.marks = [bookmark("one")];
  await pc.sync();
  await phone.sync();
  return { drive, pc, phone };
}

describe("syncMarks", () => {
  it("keeps the bookmarks that two devices each added", async () => {
    const { drive, pc, phone } = await pcAndPhone();
    pc.marks.push(bookmark("pc"));
    phone.marks.push(bookmark("phone"));
    await pc.sync();
    expect(await phone.sync()).toEqual(["book"]);
    await pc.sync();
    expect(pc.shows()).toEqual(["one", "pc", "phone"]);
    expect(phone.shows()).toEqual(["one", "pc", "phone"]);
    expect(drive.names()).toEqual(["marks-pc.json", "marks-phone.json"]);
  });

  it.each([undefined, "send", "receive"] as const)(
    "brings the bookmarks back when the library file was lost (%s)",
    async (direction) => {
      const { drive, pc, phone } = await pcAndPhone();
      phone.marks.push(bookmark("phone"));
      await phone.sync();
      phone.direction = direction;
      await phone.sync();
      // A new library file; the sync notes beside it stayed.
      phone.marks = [];
      phone.library = "db-2";
      expect(await phone.sync()).toEqual(["book"]);
      expect(phone.shows()).toEqual(["one", "phone"]);
      await pc.sync();
      expect(pc.shows()).toEqual(["one", "phone"]);
      expect(drive.names()).toEqual(["marks-pc.json", "marks-phone.json"]);
      // Only once: a removal after that stands.
      phone.remove("phone", 99);
      await phone.sync();
      expect(phone.shows()).toEqual(["one"]);
    },
  );

  it("carries a removal, and an Undo after it", async () => {
    const { pc, phone } = await pcAndPhone();
    const one = phone.marks[0];
    phone.remove("one", 50);
    await phone.sync();
    await pc.sync();
    expect(pc.shows()).toEqual([]);
    phone.marks = [{ ...one, updatedAt: 60 }];
    await phone.sync();
    await pc.sync();
    expect(pc.shows()).toEqual(["one"]);
  });

  it("neither writes nor downloads while nothing changed", async () => {
    const empty = memoryDrive();
    await device("pc", empty).sync();
    expect(empty.names()).toEqual([]);

    const { drive, pc } = await pcAndPhone();
    await pc.sync();
    vi.clearAllMocks();
    expect(await pc.sync()).toEqual([]);
    expect(drive.store.download).not.toHaveBeenCalled();
    expect(drive.store.update).not.toHaveBeenCalled();
  });

  it("keeps bookmarks of a book it lacks for when the book comes", async () => {
    const drive = memoryDrive();
    const pc = device("pc", drive);
    const phone = device("phone", drive);
    pc.marks = [bookmark("one")];
    phone.books = [];
    await pc.sync();
    await phone.sync();
    // Not its book, so its file does not carry the marks on.
    expect(drive.names()).toEqual(["marks-pc.json"]);
    phone.books = ["book"];
    expect(phone.shows()).toEqual(["one"]);
  });

  it("skips a file it cannot read and reads the others", async () => {
    const { drive, phone } = await pcAndPhone();
    await drive.store.create("t", "marks-later.json", '{"version":9}');
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await phone.sync();
    expect(warn).toHaveBeenCalledOnce();
    expect(phone.shows()).toEqual(["one"]);
    warn.mockRestore();
  });

  it("reads the files again next time when storing them failed", async () => {
    const drive = memoryDrive();
    const pc = device("pc", drive);
    pc.marks = [bookmark("one")];
    await pc.sync();
    const phone = device("phone", drive);
    const push = vi
      .spyOn(phone.storage, "setItem")
      .mockImplementationOnce(() => {
        throw new Error("full");
      });
    await expect(phone.sync()).rejects.toThrow("full");
    push.mockRestore();
    await phone.sync();
    expect(phone.shows()).toEqual(["one"]);
  });
});

describe("syncMarks, one direction", () => {
  it("send only shares and takes nothing; get only takes and writes nothing", async () => {
    const drive = memoryDrive();
    const pc = device("pc", drive, "send");
    const phone = device("phone", drive, "receive");
    const tablet = device("tablet", drive);
    pc.marks = [bookmark("pc")];
    phone.marks = [bookmark("phone")];
    tablet.marks = [bookmark("tablet")];
    for (const d of [pc, tablet, phone, pc]) await d.sync();
    expect(pc.shows()).toEqual(["pc"]);
    expect(phone.shows()).toEqual(["pc", "phone", "tablet"]);
    expect(tablet.shows()).toEqual(["pc", "tablet"]);
    expect(drive.names()).toEqual(["marks-pc.json", "marks-tablet.json"]);
  });

  it("brings back what was removed here while this device only got", async () => {
    const { pc, phone } = await pcAndPhone();
    phone.direction = "receive";
    await phone.sync();
    phone.remove("one", 50);
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    await pc.sync();
    expect([pc.shows(), phone.shows()]).toEqual([["one"], ["one"]]);
  });

  it("keeps what others removed while this device only sent", async () => {
    const { pc, phone } = await pcAndPhone();
    phone.direction = "send";
    await phone.sync();
    pc.remove("one", 50);
    await pc.sync();
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    await pc.sync();
    expect([pc.shows(), phone.shows()]).toEqual([["one"], ["one"]]);
  });

  it("does not bring back a mark whose removal was sent before", async () => {
    const { phone } = await pcAndPhone();
    phone.remove("one", 50);
    await phone.sync();
    // The PC has not synced since: its file still has the mark.
    phone.direction = "receive";
    await phone.sync();
    phone.direction = "both";
    await phone.sync();
    expect(phone.shows()).toEqual([]);
  });
});

describe("syncMarks after joining an account", () => {
  const joined = (kept?: Partial<KeptOut>, at = 100) => ({
    [JOINED_KEY]: JSON.stringify({ account: "a@example.com", at }),
    [KEPT_OUT_KEY]: JSON.stringify({
      here: { books: [], keys: [], places: [] },
      there: { books: [], keys: [], places: [] },
      ...kept,
    }),
  });

  it("keeps the bookmarks of both sides for a book on both", async () => {
    const drive = memoryDrive();
    const tablet = device("tablet", drive);
    tablet.marks = [bookmark("account")];
    await tablet.sync();
    const pc = device("pc", drive, "both", memoryStorage(joined()));
    pc.marks = [bookmark("here")];
    await pc.sync();
    await tablet.sync();
    expect(pc.shows()).toEqual(["account", "here"]);
    expect(tablet.shows()).toEqual(["account", "here"]);
  });

  it("deletes nothing on either side for a removal from before", async () => {
    const drive = memoryDrive();
    const both = [bookmark("gone here"), bookmark("gone there")];
    const tablet = device("tablet", drive);
    tablet.marks = [...both];
    tablet.remove("gone there", 50);
    await tablet.sync();
    const pc = device("pc", drive, "both", memoryStorage(joined()));
    pc.marks = [...both];
    pc.remove("gone here", 50);
    await pc.sync();
    await tablet.sync();
    expect(pc.shows()).toEqual(["gone here", "gone there"]);
    expect(tablet.shows()).toEqual(["gone here", "gone there"]);
    // A removal made since then counts as always.
    pc.remove("gone here", 150);
    await pc.sync();
    await tablet.sync();
    expect(tablet.shows()).toEqual(["gone there"]);
  });

  it("holds the marks of a book kept apart until it joins", async () => {
    const drive = memoryDrive();
    const tablet = device("tablet", drive);
    tablet.marks = [bookmark("account")];
    await tablet.sync();
    const here = { books: ["book"], keys: [], places: [] };
    const storage = memoryStorage(joined({ here }));
    const pc = device("pc", drive, "both", storage);
    pc.marks = [bookmark("here")];
    await pc.sync();
    expect(pc.shows()).toEqual(["here"]);
    expect(drive.names()).toEqual(["marks-tablet.json"]);
    // Added later, under Not synced on the Account page.
    storage.setItem(KEPT_OUT_KEY, joined()[KEPT_OUT_KEY]);
    await pc.sync();
    await tablet.sync();
    expect(pc.shows()).toEqual(["account", "here"]);
    expect(tablet.shows()).toEqual(["account", "here"]);
  });
});
