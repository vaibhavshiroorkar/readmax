import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings/settings";
import { statusRoom } from "./ReaderStatus";

// The user (2026-12-16): "scroll mode bottom stats are overlapping text".
// Pages leave a margin for the status line; scrolled text ran under it.
describe("room for the status line", () => {
  it("is kept below scrolled text", () => {
    expect(statusRoom({ ...DEFAULT_SETTINGS, flow: "scrolled" }, false)).toBe(
      true,
    );
  });

  it("is not needed on pages, which have their own margin", () => {
    expect(statusRoom({ ...DEFAULT_SETTINGS, flow: "paginated" }, false)).toBe(
      false,
    );
  });

  it("is not needed when the status line shows nothing", () => {
    const off = {
      ...DEFAULT_SETTINGS,
      flow: "scrolled" as const,
      statusChapter: false,
      statusTimeLeft: false,
      statusProgress: false,
      statusClock: false,
    };
    expect(statusRoom(off, false)).toBe(false);
  });

  it("is not needed for fixed-layout books, which never scroll as text", () => {
    expect(statusRoom({ ...DEFAULT_SETTINGS, flow: "scrolled" }, true)).toBe(
      false,
    );
  });
});
