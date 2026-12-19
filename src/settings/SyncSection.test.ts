// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  DIRECTIONS,
  directionNote,
  switchNote,
  switchState,
} from "./SyncSection";

describe("the Sync switch", () => {
  it("is On only when books and reading progress both sync", () => {
    expect(switchState(true, true)).toBe("on");
    expect(switchState(false, false)).toBe("off");
    expect(switchState(true, false)).toBe("mixed");
    expect(switchState(false, true)).toBe("mixed");
  });

  it("says which part syncs when only one does", () => {
    expect(switchNote(true, false)).toMatch(/^Only your place/);
    expect(switchNote(false, true)).toMatch(/^Only books/);
  });
});

describe("the direction buttons", () => {
  it("offer both ways first, each with its own note", () => {
    expect(DIRECTIONS.map(([d]) => d)).toEqual(["both", "send", "receive"]);
    const notes = DIRECTIONS.map(([d]) => directionNote(d));
    expect(new Set(notes).size).toBe(3);
  });
});
