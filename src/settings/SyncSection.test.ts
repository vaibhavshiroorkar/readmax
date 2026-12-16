// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { switchNote, switchState } from "./SyncSection";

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
