// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_MS,
  IDLE_CHECK_MS,
  OPEN_SYNC_MS,
  useSyncTriggers,
} from "./useSync";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Each automatic round: true when forced (a full sync), false for a check. */
const rounds = vi.hoisted(() => ({
  list: [] as boolean[],
  flushed: 0,
  books: vi.fn(),
  settings: vi.fn(),
  flushBooks: vi.fn(),
  scanned: undefined as
    | undefined
    | ((event: { report: { added: number; updated: number } }) => void),
}));

vi.mock("./autoSync", () => ({
  autoSyncNow: async (force: boolean) => {
    rounds.list.push(force);
  },
}));
vi.mock("./sync", () => ({
  syncSoon: rounds.settings,
  flushSync: () => {
    rounds.flushed += 1;
  },
  onSyncStatus: () => () => undefined,
  syncStatus: () => ({}),
}));
vi.mock("./books/bookSync", () => ({
  bookSyncSoon: Object.assign(rounds.books, { flush: rounds.flushBooks }),
}));
vi.mock("../library/library", () => ({
  onScanned: async (callback: typeof rounds.scanned) => {
    rounds.scanned = callback;
    return () => undefined;
  },
}));

function Triggers() {
  useSyncTriggers();
  return null;
}

let visibility: DocumentVisibilityState = "visible";
let focused = true;
let root: Root;

function setVisible(v: DocumentVisibilityState) {
  visibility = v;
  document.dispatchEvent(new Event("visibilitychange"));
}

const forced = () => rounds.list.filter((f) => f).length;
const checks = () => rounds.list.filter((f) => !f).length;
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

describe("sync on its own", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    rounds.list = [];
    vi.clearAllMocks();
    rounds.flushed = 0;
    visibility = "visible";
    focused = true;
    vi.spyOn(document, "visibilityState", "get").mockImplementation(
      () => visibility,
    );
    vi.spyOn(document, "hasFocus").mockImplementation(() => focused);
    root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Triggers)));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("runs a full sync at launch", () => {
    expect(rounds.list).toEqual([true]);
  });

  it("checks Drive every 20 s while the app is in front", async () => {
    await wait(CHECK_MS - 1000);
    expect(checks()).toBe(0);
    await wait(1000);
    expect(checks()).toBe(1);
    await wait(CHECK_MS);
    expect(checks()).toBe(2);
  });

  it("checks once a minute while the window is open behind others", async () => {
    focused = false;
    await wait(CHECK_MS * 2);
    expect(checks()).toBe(0);
    await wait(IDLE_CHECK_MS - CHECK_MS * 2);
    expect(checks()).toBe(1);
  });

  it("does not check while hidden, and sends pending changes as it hides", async () => {
    setVisible("hidden");
    expect(rounds.flushed).toBe(1);
    expect(rounds.flushBooks).toHaveBeenCalledOnce();
    await wait(OPEN_SYNC_MS * 2);
    expect(rounds.list).toEqual([true]);
  });

  it("checks at once on return, and when the window gets focus", async () => {
    setVisible("hidden");
    await wait(30_000);
    setVisible("visible");
    await act(async () => undefined);
    expect(checks()).toBe(1);
    await wait(15_000);
    focused = true;
    window.dispatchEvent(new Event("focus"));
    await act(async () => undefined);
    expect(checks()).toBe(2);
  });

  it("does not check twice for a quick switch away and back", async () => {
    setVisible("hidden");
    setVisible("visible");
    window.dispatchEvent(new Event("focus"));
    await act(async () => undefined);
    expect(checks()).toBe(0);
  });

  it("syncs books and their settings after a scan changes the library", () => {
    rounds.scanned!({ report: { added: 0, updated: 0 } });
    expect(rounds.books).not.toHaveBeenCalled();
    rounds.scanned!({ report: { added: 1, updated: 0 } });
    rounds.scanned!({ report: { added: 0, updated: 1 } });
    expect(rounds.books).toHaveBeenCalledTimes(2);
    expect(rounds.settings).toHaveBeenCalledTimes(2);
  });

  it("runs a full sync when the network comes back", async () => {
    window.dispatchEvent(new Event("online"));
    await act(async () => undefined);
    expect(forced()).toBe(2);
  });

  it("runs a full sync every 5 minutes as a fallback", async () => {
    await wait(OPEN_SYNC_MS);
    expect(forced()).toBe(2);
  });
});
