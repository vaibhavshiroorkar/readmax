// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../ui/platform", () => ({ isAndroid: true }));

import {
  accessToken,
  beginSwitch,
  cancelSwitch,
  commitSwitch,
  signOut,
} from "./google";

/** Play services, by account: each one hands out its own token. */
function playServices(picked: string | null) {
  invoke.mockImplementation(async (cmd: string, payload?: unknown) => {
    const args = (payload as { args?: { account?: string | null } })?.args;
    if (cmd === "plugin:library|google_choose_account")
      return { account: picked };
    if (cmd === "plugin:library|google_authorize")
      return { accessToken: `token-for-${args?.account ?? "default"}` };
    return undefined;
  });
}

const authorizeCalls = () =>
  invoke.mock.calls.filter((c) => c[0] === "plugin:library|google_authorize");
const cleared = () =>
  invoke.mock.calls
    .filter((c) => c[0] === "plugin:library|google_clear_token")
    .map((c) => (c[1] as { args: { token: string } }).args.token);

beforeEach(() => {
  localStorage.clear();
  invoke.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 200 })),
  );
});

describe("switching accounts on Android", () => {
  it("keeps every token call on the old account while the new one is held", async () => {
    playServices("new@x.com");
    expect(await beginSwitch("old@x.com")).toBe("token-for-new@x.com");
    expect(await accessToken()).toBe("token-for-old@x.com");
  });

  it("moves token calls to the new account on commit and revokes the old", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    expect(await commitSwitch()).toBe(true);
    expect(await accessToken()).toBe("token-for-new@x.com");
    expect(cleared()).toEqual(["token-for-old@x.com"]);
  });

  it("drops the held account on cancel and stays on the old one", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await cancelSwitch();
    expect(cleared()).toEqual(["token-for-new@x.com"]);
    expect(await accessToken()).toBe("token-for-old@x.com");
  });

  it("treats a closed picker as a cancelled sign-in", async () => {
    playServices(null);
    await expect(beginSwitch("old@x.com")).rejects.toThrow(
      "Sign-in cancelled.",
    );
    expect(authorizeCalls()).toHaveLength(0);
  });

  it("forgets the account on sign-out", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await cancelSwitch();
    await signOut();
    invoke.mockClear();
    await accessToken();
    expect(authorizeCalls()[0][1]).toMatchObject({ args: { account: null } });
  });
});
