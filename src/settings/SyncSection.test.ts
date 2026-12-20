// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { directionNote, switchNote, switchState } from "./SyncSection";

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

describe("the account direction", () => {
  it("explains the role of this device", () => {
    expect(directionNote(null, "pc")).toMatch(/both ways/);
    expect(directionNote("pc", "pc")).toMatch(/Only this device/);
    expect(directionNote("phone", "pc")).toMatch(/stay on this device/);
  });
});
