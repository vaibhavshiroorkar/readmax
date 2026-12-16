// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OPEN_SYNC_MS, useSyncTriggers } from "./useSync";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const calls = vi.hoisted(() => ({ places: 0 }));

vi.mock("./sync", () => ({
  syncNow: async () => {
    calls.places += 1;
  },
  flushSync: () => undefined,
  onSyncStatus: () => () => undefined,
  syncStatus: () => ({}),
}));
vi.mock("./books/bookSync", () => ({
  bookSyncNow: async () => undefined,
  bookSyncSoon: () => undefined,
}));
vi.mock("../library/library", () => ({
  onScanned: async () => () => undefined,
}));

function Triggers() {
  useSyncTriggers();
  return null;
}

describe("sync on its own", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.places = 0;
  });
  afterEach(() => vi.useRealTimers());

  it("runs at launch and again while the app stays open", async () => {
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(createElement(Triggers)));
    expect(calls.places).toBe(1);
    await act(async () => vi.advanceTimersByTime(OPEN_SYNC_MS - 60_000));
    expect(calls.places).toBe(1);
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(calls.places).toBe(2);
    await act(async () => vi.advanceTimersByTime(OPEN_SYNC_MS));
    expect(calls.places).toBe(3);
    act(() => root.unmount());
  });
});
