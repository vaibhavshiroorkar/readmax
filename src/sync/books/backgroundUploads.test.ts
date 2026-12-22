import { expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../../account/google", () => ({ accountInUse: () => null }));
vi.mock("../../ui/platform", () => ({ isAndroid: true }));

import { clearUploads, stopUploads } from "./backgroundUploads";

it("says so when the background job could not be stopped", async () => {
  invoke.mockRejectedValue(new Error("no"));
  // Before the account changes a job that goes on is not acceptable.
  await expect(stopUploads()).rejects.toThrow("no");
  await expect(clearUploads()).resolves.toBeUndefined();
  expect(invoke).toHaveBeenCalledWith("book_sync_queue", { request: null });
});
