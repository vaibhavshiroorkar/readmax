// @vitest-environment jsdom
// Account > Sync now. The user (2026-12-26): "remove sync now button when
// sync is on, keep it only for off mode".
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const google = vi.hoisted(() => ({ accessToken: vi.fn(async () => "token") }));
vi.mock("../account/google", () => ({ ...google, signIn: async () => {} }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async () => ({ books: [], deleted: [] }),
}));
vi.mock("./DevicesSection", () => ({
  DevicesSection: () => null,
  useDevices: () => ({}),
}));
const round = vi.hoisted(() => ({
  books: true,
  finish: () => {},
  start: vi.fn(),
}));
vi.mock("../sync/oneRound", async (original) => ({
  ...(await original<typeof import("../sync/oneRound")>()),
  roundHasBooks: () => round.books,
  syncOneRound: () => {
    round.start();
    return new Promise<void>((done) => (round.finish = done));
  },
}));

let root: Root;
let host: HTMLElement;
const syncNow = () =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent === "Sync now",
  );

async function show(off: boolean) {
  localStorage.clear();
  if (off) localStorage.setItem("readmax.sync.off", "1");
  vi.resetModules();
  const { SyncSection } = await import("./SyncSection");
  await act(async () => root.render(createElement(SyncSection)));
}

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  round.books = true;
  round.start.mockClear();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

describe("the Sync now button", () => {
  it("is not there while sync is on", async () => {
    await show(false);
    expect(host.textContent).toContain("Sync");
    expect(syncNow()).toBeUndefined();
  });

  it("runs one round with sync off, and cannot start two", async () => {
    await show(true);
    expect(host.textContent).toContain("Syncs once, books too");
    await act(async () => syncNow()!.click());
    expect(round.start).toHaveBeenCalledTimes(1);
    expect(syncNow()!.disabled).toBe(true);
    await act(async () => round.finish());
    expect(syncNow()!.disabled).toBe(false);
    expect(
      host.querySelector('[role="switch"]')!.getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("says when books are not part of it", async () => {
    round.books = false;
    await show(true);
    expect(host.textContent).toContain("Syncs once, without books");
  });
});
