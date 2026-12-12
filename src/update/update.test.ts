import { describe, expect, it } from "vitest";
import { updateChannel } from "./useUpdate";

const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158 Edg/158";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/158 Mobile";

describe("updateChannel", () => {
  it("uses the Tauri updater on Windows and the APK on Android", () => {
    expect(updateChannel(WINDOWS, false)).toBe("desktop");
    expect(updateChannel(ANDROID, false)).toBe("android");
  });

  it("skips dev builds, which would replace themselves with a release", () => {
    expect(updateChannel(WINDOWS, true)).toBeNull();
    expect(updateChannel(ANDROID, true)).toBeNull();
  });
});
