import { describe, expect, it } from "vitest";
import {
  changes,
  merge,
  parseRegisters,
  stamp,
  type Registers,
} from "./registers";

const all = () => true;

describe("stamp", () => {
  it("stamps a first sync 0, so a fresh install's defaults lose", () => {
    const own = stamp(null, null, { look: "light" }, 500, all);
    expect(own).toEqual({ look: { v: "light", at: 0 } });
    const merged = merge(own, [{ look: { v: "dark", at: 100 } }]);
    expect(merged.look.v).toBe("dark");
  });

  it("stamps only what changed here since the last sync", () => {
    const prev: Registers = {
      look: { v: "light", at: 10 },
      "reader.font": { v: "sans", at: 20 },
    };
    const seen = { look: "light", "reader.font": "sans" };
    const own = stamp(
      prev,
      seen,
      { look: "dark", "reader.font": "sans" },
      99,
      all,
    );
    expect(own.look).toEqual({ v: "dark", at: 99 });
    expect(own["reader.font"]).toEqual({ v: "sans", at: 20 });
  });

  it("keeps a value this device could not apply, instead of undoing it", () => {
    // A newer Readmax chose a theme this version does not have.
    const prev: Registers = { "reader.theme": { v: "neon", at: 40 } };
    const seen = { "reader.theme": "light" };
    const own = stamp(prev, seen, { "reader.theme": "light" }, 99, all);
    expect(own["reader.theme"]).toEqual({ v: "neon", at: 40 });
  });

  it("marks a key gone from this device as removed", () => {
    const prev: Registers = { "group.a": { v: { name: "A" }, at: 10 } };
    const seen = { "group.a": { name: "A" } };
    expect(stamp(prev, seen, {}, 50, all)["group.a"]).toEqual({
      v: null,
      at: 50,
    });
  });

  it("leaves alone a key this device cannot hold yet", () => {
    const prev: Registers = { "tag.h1|x": { v: true, at: 10 } };
    const own = stamp(
      prev,
      { "tag.h1|x": true },
      {},
      50,
      (k) => !k.startsWith("tag.h1"),
    );
    expect(own["tag.h1|x"]).toEqual({ v: true, at: 10 });
  });

  it("does not stamp a removal twice", () => {
    const prev: Registers = { "group.a": { v: null, at: 10 } };
    expect(stamp(prev, {}, {}, 50, all)["group.a"]).toEqual({
      v: null,
      at: 10,
    });
  });
});

describe("merge", () => {
  it("keeps the newest value per key from every device", () => {
    const own: Registers = {
      look: { v: "dark", at: 30 },
      "reader.font": { v: "sans", at: 5 },
    };
    const other: Registers = {
      look: { v: "light", at: 10 },
      "reader.font": { v: "serif", at: 40 },
      "group.b": { v: { name: "B" }, at: 1 },
    };
    expect(merge(own, [other])).toEqual({
      look: { v: "dark", at: 30 },
      "reader.font": { v: "serif", at: 40 },
      "group.b": { v: { name: "B" }, at: 1 },
    });
  });

  it("breaks a tie the same way on both devices", () => {
    const a: Registers = { look: { v: "dark", at: 0 } };
    const b: Registers = { look: { v: "light", at: 0 } };
    expect(merge(a, [b]).look).toEqual(merge(b, [a]).look);
  });
});

describe("changes", () => {
  it("lists what to set and what to remove", () => {
    const merged: Registers = {
      look: { v: "dark", at: 3 },
      "group.a": { v: null, at: 4 },
      "group.b": { v: { name: "B" }, at: 5 },
      same: { v: 1, at: 1 },
    };
    const snap = { look: "light", "group.a": { name: "A" }, same: 1 };
    expect(changes(merged, snap, all)).toEqual({
      set: { look: "dark", "group.b": { name: "B" } },
      remove: ["group.a"],
    });
  });

  it("skips keys this device cannot hold yet", () => {
    const merged: Registers = { "tag.h1|x": { v: true, at: 3 } };
    expect(changes(merged, {}, () => false)).toEqual({ set: {}, remove: [] });
  });
});

describe("parseRegisters", () => {
  it("drops malformed entries and keeps the rest", () => {
    expect(
      parseRegisters({
        good: { v: "x", at: 1 },
        noTime: { v: "x" },
        badTime: { v: "x", at: "1" },
        nothing: null,
        removed: { v: null, at: 2 },
      }),
    ).toEqual({ good: { v: "x", at: 1 }, removed: { v: null, at: 2 } });
  });

  it("reads anything but an object as empty", () => {
    expect(parseRegisters([1, 2])).toEqual({});
    expect(parseRegisters("x")).toEqual({});
  });
});
