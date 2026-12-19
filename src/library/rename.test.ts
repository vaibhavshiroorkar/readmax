// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn<(cmd: string, args?: unknown) => Promise<undefined>>(),
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  convertFileSrc: (p: string) => p,
}));

import { renameBook } from "./library";
import { onSettingsChanged } from "../sync/signals";

describe("renameBook", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue(undefined);
  });

  it("stores the new title and tells sync", async () => {
    const told = vi.fn();
    const stop = onSettingsChanged(told);
    await renameBook("aa", "  Dune (my copy) ");
    stop();
    expect(invoke).toHaveBeenCalledWith("set_book_title", {
      hash: "aa",
      title: "Dune (my copy)",
    });
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("goes back to the book's own title on null or blank", async () => {
    await renameBook("aa", null);
    await renameBook("aa", "   ");
    expect(invoke.mock.calls).toEqual([
      ["set_book_title", { hash: "aa", title: null }],
      ["set_book_title", { hash: "aa", title: null }],
    ]);
  });
});
