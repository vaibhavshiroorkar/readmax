// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const native = vi.hoisted(() => ({
  calls: [] as string[],
  open: async () => undefined as void,
  browser: async () => undefined as void,
  escape: null as null | (() => void),
}));

vi.mock("./api", () => {
  const call = (name: string) => async () => {
    native.calls.push(name);
  };
  return {
    openGoogle: (text: string) => {
      native.calls.push(`open ${text}`);
      return native.open();
    },
    placeGoogle: call("place"),
    showGoogle: async (visible: boolean) => {
      native.calls.push(visible ? "show" : "hide");
    },
    googleBack: call("back"),
    googleInBrowser: call("in browser"),
    closeGoogle: call("close"),
    searchInBrowser: (text: string) => {
      native.calls.push(`browser ${text}`);
      return native.browser();
    },
    onGoogleEscape: async (f: () => void) => {
      native.escape = f;
      return () => undefined;
    },
  };
});
vi.mock("../../ui/useBackLayer", () => ({ useBackLayer: () => undefined }));
// The sheet stands still when the test says so.
const motion = vi.hoisted(() => ({ rest: [] as (() => void)[] }));
vi.mock("../../ui/settled", () => ({
  settled: () => new Promise<void>((resolve) => motion.rest.push(resolve)),
}));
vi.mock("../../util/log", () => ({
  logFailure: (_t: string, e: unknown) => String(e),
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

const { GoogleSheet } = await import("./GoogleSheet");

let root: Root;
const onClose = vi.fn();
const onError = vi.fn();

beforeEach(() => {
  motion.rest = [];
  native.calls = [];
  native.open = async () => undefined;
  native.browser = async () => undefined;
  onClose.mockReset();
  onError.mockReset();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const render = (leaving = false) =>
  act(async () =>
    root.render(
      <GoogleSheet
        text="a truth"
        leaving={leaving}
        onClose={onClose}
        onError={onError}
      />,
    ),
  );
const land = () =>
  act(async () => motion.rest.splice(0).forEach((rest) => rest()));
const button = (name: string) =>
  document.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;

it("shows Google only once the sheet has landed", async () => {
  await render();
  expect(native.calls).toEqual([]);
  await land();
  expect(native.calls).toEqual(["open a truth"]);
});

it("never opens Google when closed on the way up", async () => {
  await render();
  await render(true);
  await land();
  expect(native.calls).toEqual([]);
});

it("takes Google away as the sheet starts to leave", async () => {
  await render();
  await land();
  await render(true);
  expect(native.calls).toEqual(["open a truth", "close"]);
});

it("closes a Google that finishes opening after the sheet closed", async () => {
  let opened = () => undefined as void;
  native.open = () => new Promise((resolve) => (opened = () => resolve()));
  await render();
  await land();
  await render(true);
  expect(native.calls).toEqual(["open a truth"]);
  await act(async () => opened());
  expect(native.calls).toEqual(["open a truth", "close"]);
});

it("closes on X, on a tap on the book and on Escape inside Google", async () => {
  await render();
  await land();
  act(() => button("Close").click());
  act(() => document.querySelector<HTMLElement>(".sheet-scrim")!.click());
  act(() => native.escape!());
  expect(onClose).toHaveBeenCalledTimes(3);
});

it("goes back and opens the page in the browser", async () => {
  await render();
  await land();
  await act(async () => button("Back").click());
  await act(async () => button("Open in browser").click());
  expect(native.calls.slice(1)).toEqual(["back", "in browser"]);
});

it("hides Google while the sheet is dragged", async () => {
  await render();
  await land();
  const handle = document.querySelector<HTMLElement>(".sheet-handle")!;
  handle.setPointerCapture = () => undefined;
  const pointer = (type: string, clientY: number) =>
    act(async () => {
      handle.dispatchEvent(new MouseEvent(type, { bubbles: true, clientY }));
    });
  await pointer("pointerdown", 10);
  await pointer("pointerup", 10);
  expect(native.calls.slice(1)).toEqual([]);
  Object.defineProperty(document.querySelector(".sheet"), "offsetHeight", {
    value: 500,
  });
  await pointer("pointerdown", 10);
  await pointer("pointermove", 20);
  await pointer("pointermove", 21);
  await pointer("pointerup", 21);
  expect(native.calls.slice(1)).toEqual(["hide"]);
  await land();
  expect(native.calls.slice(1)).toEqual(["hide", "show"]);
});

it("falls back to the browser when Google cannot show here", async () => {
  native.open = () => Promise.reject(new Error("no web view"));
  await render();
  await land();
  expect(native.calls).toContain("browser a truth");
  expect(onClose).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
});

it("says so when the browser does not open either", async () => {
  native.open = () => Promise.reject(new Error("no web view"));
  native.browser = () => Promise.reject(new Error("no browser"));
  await render();
  await land();
  expect(onError).toHaveBeenCalledWith(
    "Could not open the search: Error: no browser",
  );
});
