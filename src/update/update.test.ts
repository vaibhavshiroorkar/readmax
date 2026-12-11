import { describe, expect, it } from "vitest";
import { updatesSupported } from "./useUpdate";

const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158 Edg/158";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/158 Mobile";

describe("updatesSupported", () => {
  it("checks for updates in Windows release builds only", () => {
    expect(updatesSupported(WINDOWS, false)).toBe(true);
    expect(updatesSupported(WINDOWS, true)).toBe(false);
    expect(updatesSupported(ANDROID, false)).toBe(false);
  });
});
