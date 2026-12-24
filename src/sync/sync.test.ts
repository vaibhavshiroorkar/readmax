// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const drive = vi.hoisted(() => ({
  files: [] as { id: string; name: string; modifiedTime: string }[],
}));
const syncOnce = vi.fn(async () => ({ kind: "done" as const, moved: [] }));
vi.mock("./engine", () => ({ syncOnce, deviceKinds: () => [] }));
vi.mock("../account/google", () => ({ accessToken: async () => "token" }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => []) }));
vi.mock("./placesSync", () => ({ syncPlaces: async () => undefined }));
vi.mock("./marksSync", () => ({ syncMarks: async () => [] }));
vi.mock("./settingsSync", () => ({ syncSettings: async () => [] }));
vi.mock("./drive", async (original) => ({
  ...(await original<typeof import("./drive")>()),
  listAll: async () => drive.files,
  download: async () => '{"version":1,"to":"new@example.com","at":1}',
}));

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

describe("syncSoon", () => {
  beforeEach(() => {
    vi.resetModules();
    syncOnce.mockClear();
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("sends page turns 10 s after the last one", async () => {
    const { syncSoon } = await import("./sync");
    syncSoon();
    await vi.advanceTimersByTimeAsync(5_000);
    syncSoon();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(syncOnce).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(syncOnce).toHaveBeenCalledTimes(1);
  });

  it("a page turn does not hold back a place edited just before", async () => {
    // One timer served both: the turn's 30 s pushed the place's 3 s back.
    const { syncSoon } = await import("./sync");
    syncSoon(3_000);
    syncSoon();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(syncOnce).toHaveBeenCalledTimes(1);
  });

  it("sends a changed setting after 3 s", async () => {
    const { settingsChanged } = await import("./signals");
    await import("./sync");
    settingsChanged();
    await vi.advanceTimersByTimeAsync(2_999);
    expect(syncOnce).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    // Earlier tests' copies of sync.ts listen too (resetModules), so the
    // count is theirs as well: the time is what this test checks.
    expect(syncOnce).toHaveBeenCalled();
  });
});

describe("a library that moved to another account", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });
  afterEach(() => {
    drive.files = [];
  });

  it("is told by the marker, until this device switches too", async () => {
    const { accountSwitched, syncNow, syncStatus } = await import("./sync");
    drive.files = [{ id: "m", name: "moved.json", modifiedTime: "" }];
    await syncNow();
    expect(syncStatus().movedTo).toBe("new@example.com");
    drive.files = [];
    accountSwitched();
    expect(syncStatus().movedTo).toBeNull();
    await syncNow();
    expect(syncStatus().movedTo).toBeNull();
  });
});

describe("books kept on this device", () => {
  it("do not send their reading places", async () => {
    vi.resetModules();
    localStorage.clear();
    syncOnce.mockClear();
    const { invoke } = await import("@tauri-apps/api/core");
    const { syncNow } = await import("./sync");
    vi.mocked(invoke).mockResolvedValue([{ hash: "mine" }, { hash: "both" }]);
    const side = { books: [], keys: [], places: [] };
    localStorage.setItem(
      "readmax.sync.keptOut",
      JSON.stringify({ here: { ...side, books: ["mine"] }, there: side }),
    );
    await syncNow();
    const [deps] = syncOnce.mock.calls[0] as unknown as [
      { ownPositions(): Promise<{ hash: string }[]> },
    ];
    expect(await deps.ownPositions()).toEqual([{ hash: "both" }]);
  });
});
