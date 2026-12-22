// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const steps = vi.hoisted(() => [] as string[]);
const step = vi.hoisted(
  () => (name: string) =>
    vi.fn(async () => {
      steps.push(name);
    }),
);
const result = vi.hoisted(() => ({ kind: "joined" as string }));
vi.mock("../account/google", () => ({
  accessToken: async () => null,
  whoAmI: async () => "new@x.com",
  beginSwitch: vi.fn(),
  commitSwitch: vi.fn(),
  cancelSwitch: vi.fn(),
}));
vi.mock("../sync/switchAccount", () => ({
  switchAccount: vi.fn(async () => {
    steps.push(`join, held ${syncHeld()}`);
    return result;
  }),
}));
vi.mock("../sync/books/backgroundUploads", () => ({
  stopUploads: step("stop uploads"),
}));
vi.mock("../sync/books/bookSync", () => ({
  bookSyncIdle: step("books idle"),
  setBookSyncOn: step("books on"),
}));
vi.mock("../sync/sync", () => ({
  syncIdle: step("sync idle"),
  syncNow: step("sync"),
  accountSwitched: step("switched"),
  deviceId: () => "pc",
  localSettings: {},
}));

import { stopUploads } from "../sync/books/backgroundUploads";
import { syncHeld } from "../sync/hold";
import { switchAccount } from "../sync/switchAccount";
import { joinAccount } from "./joinAccount";

const run = () => joinAccount({ choose: async () => null, picking: () => {} });

describe("joining an account", () => {
  beforeEach(() => {
    steps.length = 0;
    result.kind = "joined";
    vi.mocked(switchAccount).mockClear();
  });

  it("stops every sync and upload first, and starts them after", async () => {
    await run();
    expect(steps).toEqual([
      "sync idle",
      "books idle",
      "stop uploads",
      "join, held true",
      "books on",
      "switched",
    ]);
    expect(syncHeld()).toBe(false);
  });

  it("does not even sign in when the upload job goes on", async () => {
    vi.mocked(stopUploads).mockRejectedValueOnce(new Error("no"));
    await expect(run()).rejects.toThrow("no");
    expect(switchAccount).not.toHaveBeenCalled();
    expect(syncHeld()).toBe(false);
  });

  it("starts nothing after a Cancel", async () => {
    result.kind = "cancelled";
    await run();
    expect(steps[steps.length - 1]).toBe("join, held true");
  });
});
