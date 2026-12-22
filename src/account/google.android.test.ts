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
  signIn,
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

  it("moves token calls to the new account on commit, revoking nothing", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await commitSwitch();
    expect(await accessToken()).toBe("token-for-new@x.com");
    // Other devices may still use the old account.
    expect(fetch).not.toHaveBeenCalled();
    expect(cleared()).toEqual([]);
  });

  it("stays on the old account on cancel, revoking nothing", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await cancelSwitch();
    expect(await accessToken()).toBe("token-for-old@x.com");
    expect(fetch).not.toHaveBeenCalled();
    await expect(commitSwitch()).rejects.toThrow("No account");
  });

  it("treats a closed picker as a cancelled sign-in", async () => {
    playServices(null);
    await expect(beginSwitch("old@x.com")).rejects.toThrow(
      "Sign-in cancelled.",
    );
    expect(authorizeCalls()).toHaveLength(0);
  });

  it("stays signed out though the other account's grant stands", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await commitSwitch();
    await signOut();
    invoke.mockClear();
    expect(await accessToken()).toBeNull();
    expect(authorizeCalls()).toHaveLength(0);
  });

  it("signs out on this device only, even offline", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await commitSwitch();
    await signOut();
    // Revoking would end sync on every device, and could hide the books.
    expect(fetch).not.toHaveBeenCalled();
    expect(cleared()).toEqual(["token-for-new@x.com"]);

    localStorage.clear();
    invoke.mockRejectedValue(new Error("offline"));
    await signOut();
    expect(await accessToken()).toBeNull();
  });

  it("lets the user pick again after signing out", async () => {
    playServices("new@x.com");
    await signOut();
    await beginSwitch(null);
    await commitSwitch();
    expect(await accessToken()).toBe("token-for-new@x.com");
  });

  it("asks for more permission on the account in use", async () => {
    playServices("new@x.com");
    await beginSwitch("old@x.com");
    await cancelSwitch();
    invoke.mockClear();
    await signIn({ books: true });
    expect(authorizeCalls()[0][1]).toMatchObject({
      args: { account: "old@x.com", interactive: true },
    });
  });
});

describe("signing in on Android with the account held apart", () => {
  it("uses no account until the commit", async () => {
    playServices("new@x.com");
    expect(await beginSwitch(null)).toBe("token-for-new@x.com");
    expect(await accessToken()).toBeNull();
    await cancelSwitch();
    expect(await accessToken()).toBeNull();
    await beginSwitch(null);
    await commitSwitch();
    expect(await accessToken()).toBe("token-for-new@x.com");
  });

  it("does not pick up an old grant on a fresh install", async () => {
    playServices(null);
    expect(await accessToken()).toBeNull();
    expect(authorizeCalls()).toEqual([]);
  });

  it("goes on with the account an older version synced with unnamed", async () => {
    playServices(null);
    localStorage.setItem("readmax.sync.lastSynced", "5");
    expect(await accessToken()).toBe("token-for-default");
  });
});
