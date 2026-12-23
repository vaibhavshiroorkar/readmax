// @vitest-environment jsdom
// What the reader asks of an Android device, and when it gives it back.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReaderMode } from "./readerMode";

const invoke = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  addPluginListener: () => Promise.resolve({ unregister: async () => {} }),
}));
vi.mock("./platform", () => ({ isAndroid: true }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Mode = Parameters<typeof useReaderMode>[1];
const base: Mode = {
  keepAwake: true,
  volumeKeys: true,
  orientation: "landscape",
};

function Reader({ open, mode }: { open: boolean; mode: Mode }) {
  useReaderMode(open, mode, () => {});
  return null;
}

let root: Root;
const show = (open: boolean, mode: Mode) =>
  act(async () => root.render(<Reader open={open} mode={mode} />));
/** The orientations asked for since the last call, in order. */
const asked = () => {
  const calls = invoke.mock.calls as unknown as [string, { args: Mode }][];
  const list = calls.map(([, { args }]) => args.orientation);
  invoke.mockClear();
  return list;
};

beforeEach(() => {
  invoke.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(async () => root.unmount()));

describe("the orientation lock", () => {
  it("holds while a book is open and lets go as it closes", async () => {
    await show(true, base);
    expect(asked()).toEqual(["landscape"]);
    await show(false, base);
    expect(asked()).toEqual(["auto"]);
  });

  it("lets go when the reader is gone without closing first", async () => {
    await show(true, base);
    asked();
    await act(async () => root.unmount());
    expect(asked()).toEqual(["auto"]);
    root = createRoot(document.createElement("div"));
  });

  it("never lets go in between, which would turn the page twice", async () => {
    await show(true, base);
    asked();
    await show(true, { ...base, volumeKeys: false });
    await show(true, { ...base, orientation: "portrait" });
    expect(asked()).toEqual(["landscape", "portrait"]);
  });
});
