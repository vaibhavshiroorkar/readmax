// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn<(cmd: string, args?: unknown) => Promise<undefined>>(),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  convertFileSrc: (p: string) => p,
}));

import { setFavourite, setReadMark } from "./library";
import { onSettingsChanged } from "../sync/signals";

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue(undefined);
});

it("marks several books in one call and tells sync once", async () => {
  const told = vi.fn();
  const stop = onSettingsChanged(told);
  await setReadMark(["aa", "bb"], "finished");
  await setReadMark(["aa"], null);
  stop();
  expect(invoke.mock.calls).toEqual([
    ["set_read_mark", { hashes: ["aa", "bb"], mark: "finished" }],
    ["set_read_mark", { hashes: ["aa"], mark: null }],
  ]);
  expect(told).toHaveBeenCalledTimes(2);
});

it("changes several favourites in one call and tells sync once", async () => {
  const told = vi.fn();
  const stop = onSettingsChanged(told);
  await setFavourite(["aa", "bb"], true);
  stop();
  expect(invoke.mock.calls).toEqual([
    ["set_favourite", { hashes: ["aa", "bb"], favourite: true }],
  ]);
  expect(told).toHaveBeenCalledTimes(1);
});
