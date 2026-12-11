import { describe, expect, it } from "vitest";
import { RESCAN_GAP_MS, rescanDue } from "./resumeRescan";

describe("rescanDue", () => {
  it("rescans on the first resume", () => {
    expect(rescanDue(1_000, null)).toBe(true);
  });

  it("waits out a quick switch away and back", () => {
    expect(rescanDue(10_000, 10_000 - RESCAN_GAP_MS + 1)).toBe(false);
    expect(rescanDue(10_000 + RESCAN_GAP_MS, 10_000)).toBe(true);
  });
});
