import { describe, expect, it } from "vitest";
import { nextPresence, type Presence } from "./presence";

const closed: Presence<string> = { shown: null, leaving: false };

describe("nextPresence", () => {
  it("shows an opened value at once", () => {
    expect(nextPresence(closed, "text")).toEqual({
      shown: "text",
      leaving: false,
    });
  });

  it("keeps the last value on screen while it leaves", () => {
    const open = nextPresence(closed, "text");
    expect(nextPresence(open, null)).toEqual({ shown: "text", leaving: true });
  });

  it("switches straight to another value, even mid-leave", () => {
    const leaving: Presence<string> = { shown: "text", leaving: true };
    expect(nextPresence(leaving, "theme")).toEqual({
      shown: "theme",
      leaving: false,
    });
  });

  it("stays closed when nothing was open", () => {
    expect(nextPresence(closed, null)).toBe(closed);
  });
});
