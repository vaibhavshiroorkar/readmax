// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn(async () => undefined));
const platform = vi.hoisted(() => ({ isAndroid: true }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("../../ui/platform", () => platform);

const { searchInBrowser } = await import("./api");

const frames: FrameRequestCallback[] = [];
const frame = async () => {
  frames.splice(0).forEach((f) => f(0));
  await Promise.resolve();
  await Promise.resolve();
};

beforeEach(() => {
  invoke.mockClear();
  frames.length = 0;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) =>
    frames.push(f),
  );
});
afterEach(() => vi.unstubAllGlobals());

it("draws the cleared page before Android's sheet pauses it", async () => {
  platform.isAndroid = true;
  const done = searchInBrowser("a truth");
  await frame();
  expect(invoke).not.toHaveBeenCalled();
  await frame();
  await done;
  expect(invoke).toHaveBeenCalledWith("search_web", { text: "a truth" });
});

it("does not wait anywhere else", () => {
  platform.isAndroid = false;
  void searchInBrowser("a truth");
  expect(invoke).toHaveBeenCalledOnce();
});
