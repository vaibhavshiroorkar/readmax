import { describe, expect, it } from "vitest";
import { scannedText } from "./FoldersView";

describe("scannedText", () => {
  it("says how long ago a folder was scanned, not a full timestamp", () => {
    const now = 1_800_000_000_000;
    expect(scannedText(now - 10 * 60_000, now)).toBe("scanned 10 minutes ago");
    expect(scannedText(null, now)).toBe("not scanned yet");
  });
});
