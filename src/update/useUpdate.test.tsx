// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateSnack } from "./updateSnack";
import { loadCheckedAt, useUpdate, type Updates } from "./useUpdate";

const check = vi.fn();
vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => Promise.resolve("0.4.39"),
}));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: () => check() }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("../util/log", () => ({
  logFailure: (_: string, e: unknown) => String(e),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const latest: { current?: Updates } = {};
function Probe() {
  const u = useUpdate();
  useEffect(() => {
    latest.current = u;
  });
  return null;
}

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => createRoot(host).render(<Probe />));
}

beforeEach(() => {
  localStorage.clear();
  check.mockReset();
  vi.stubEnv("DEV", false);
});

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

describe("useUpdate", () => {
  it("records when the start-up check answered", async () => {
    check.mockResolvedValue(null);
    await mount();
    expect(latest.current!.state.kind).toBe("current");
    expect(latest.current!.version).toBe("0.4.39");
    expect(latest.current!.checkedAt).not.toBeNull();
    expect(loadCheckedAt()).toBe(latest.current!.checkedAt);
  });

  it("says a dev build is off from the start", async () => {
    vi.stubEnv("DEV", true);
    await mount();
    expect(latest.current!.state.kind).toBe("off");
    expect(latest.current!.checkedAt).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it("puts a failed check in the snackbar and keeps the last time", async () => {
    check.mockResolvedValue(null);
    await mount();
    const before = latest.current!.checkedAt;
    check.mockRejectedValue(new Error("offline"));
    await act(() => latest.current!.check());
    expect(latest.current!.checkedAt).toBe(before);
    expect(updateSnack(latest.current!.state, vi.fn(), vi.fn())).toMatchObject({
      text: "Could not check for updates: Error: offline",
      tone: "error",
    });
  });
});
