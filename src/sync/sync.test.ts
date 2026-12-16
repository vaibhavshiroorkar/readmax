// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const syncOnce = vi.fn(async () => ({ kind: "done" as const, moved: [] }));
vi.mock("./engine", () => ({ syncOnce, deviceKinds: () => [] }));
vi.mock("../account/google", () => ({ accessToken: async () => "token" }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => [] }));
vi.mock("./placesSync", () => ({ syncPlaces: async () => undefined }));

describe("syncBeforeOpen", () => {
  beforeEach(() => {
    vi.resetModules();
    syncOnce.mockClear();
    localStorage.clear();
  });

  it("opens at once after a fresh pull", async () => {
    // Every open waited on a Drive round trip (0.7 to 3 s on the emulator),
    // even right after the pull at launch.
    const { syncBeforeOpen, syncNow, syncStatus } = await import("./sync");
    await syncNow();
    expect(syncOnce).toHaveBeenCalledTimes(1);
    await syncBeforeOpen(3000, syncStatus().lastSynced! + 5_000);
    expect(syncOnce).toHaveBeenCalledTimes(1);
  });

  it("pulls first when the last pull is old", async () => {
    const { syncBeforeOpen, syncNow, syncStatus } = await import("./sync");
    await syncNow();
    await syncBeforeOpen(3000, syncStatus().lastSynced! + 31_000);
    expect(syncOnce).toHaveBeenCalledTimes(2);
  });

  it("pulls first when it never synced", async () => {
    const { syncBeforeOpen } = await import("./sync");
    await syncBeforeOpen();
    expect(syncOnce).toHaveBeenCalledTimes(1);
  });
});
