// The user (2026-12-22), on "12 books waiting for another device to upload":
// "what is this? why isn't it automatic?" Two of the twelve were empty test
// entries; nothing said the rest were on the phone.
import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "./libraryFile";
import { assignWaiting, waitingHolders, type HolderInfo } from "./waiting";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-22T12:00:00Z");

const has = (hash: string, size?: number): LibraryEntry => ({
  hash,
  at: 1,
  deleted: false,
  size,
});
const info = (patch: Partial<HolderInfo> = {}): HolderInfo => ({
  kind: "android",
  name: "Pixel 8",
  uploads: null,
  ...patch,
});
const seen = (days: Record<string, number>) =>
  new Map(Object.entries(days).map(([id, d]) => [id, NOW - d * DAY]));

describe("books waiting for another device", () => {
  it("does not count an empty book, but counts one of unknown size", () => {
    const lists = [
      { device: "phone", books: [has("real", 10), has("empty", 0), has("x")] },
    ];
    const holders = waitingHolders(
      ["real", "empty", "x"],
      lists,
      seen({ phone: 1 }),
      NOW,
    );
    expect([...holders.keys()]).toEqual(["real", "x"]);
  });

  it("does not count a book only a gone device lists, until it is back", () => {
    const lists = [{ device: "old", books: [has("a", 10)] }];
    const at = (days: number) =>
      waitingHolders(["a"], lists, seen({ old: days }), NOW).size;
    expect(at(31)).toBe(0);
    expect(at(29)).toBe(1);
    expect(waitingHolders(["a"], lists, new Map(), NOW).size).toBe(0);
  });

  it("ignores a device that deleted the book", () => {
    const lists = [
      { device: "tablet", books: [{ ...has("a", 10), deleted: true }] },
      { device: "phone", books: [has("a", 10)] },
    ];
    const holders = waitingHolders(
      ["a"],
      lists,
      seen({ tablet: 0, phone: 1 }),
      NOW,
    );
    expect(holders.get("a")).toEqual(["phone"]);
  });

  it("counts each book once, for the device most likely to send it", () => {
    const holders = new Map([
      ["a", ["tablet", "phone"]],
      ["b", ["tablet"]],
      ["c", ["phone", "pc"]],
    ]);
    const off = { hold: "off" as const, background: false };
    const waiting = assignWaiting(
      holders,
      new Map([
        ["tablet", info({ name: "Tab", uploads: off })],
        ["phone", info()],
        ["pc", info({ kind: "windows", name: "PC" })],
      ]),
    );
    // "a": the tablet was seen last, but its book sync is off.
    expect(waiting).toEqual([
      { ...info(), books: 2 },
      { ...info({ name: "Tab", uploads: off }), books: 1 },
    ]);
  });
});
