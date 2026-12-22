// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const google = vi.hoisted(() => ({
  token: "token" as string | null,
  accessToken: vi.fn(async () => google.token),
  whoAmI: vi.fn(async () => "me@x.com"),
  signOut: vi.fn(async () => void (google.token = null)),
  openPermissions: vi.fn(async () => {}),
  cancelSignIn: vi.fn(async () => {}),
}));
const calls = vi.hoisted(() => [] as string[]);
const joining = vi.hoisted(() => ({
  joinAccount: vi.fn(),
}));
vi.mock("../account/google", () => google);
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string) => {
    calls.push(cmd);
    return { books: [{ hash: "a" }, { hash: "b" }], deleted: [] };
  }),
}));
vi.mock("../sync/sync", () => ({ syncNow: async () => {} }));
vi.mock("../sync/useSync", () => ({ useSyncStatus: () => ({}) }));
vi.mock("../sync/books/bookSync", () => ({
  setBookSyncOn: () => localStorage.removeItem("readmax.books.on"),
  bookSyncNow: async () => {},
}));
vi.mock("../sync/books/backgroundUploads", () => ({
  stopUploads: async () => void calls.push("stop uploads"),
}));
vi.mock("./SyncSection", () => ({ SyncSection: () => null }));
vi.mock("./SwitchAccount", () => ({
  SwitchAccount: () => createElement("p", null, "moving"),
}));
vi.mock("./joinAccount", async (original) => ({
  ...(await original<typeof import("./joinAccount")>()),
  joinAccount: joining.joinAccount,
}));

import type { Choice } from "../sync/join";
import type { Question } from "../sync/switchAccount";
import { AccountCategory } from "./AccountCategory";

const QUESTION: Question = {
  email: "new@x.com",
  here: 2,
  there: 3,
  both: 1,
  devices: 1,
  choices: ["combine", "mine", "theirs"],
};

let root: Root;
let host: HTMLElement;
const click = (name: string) =>
  act(async () =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent!.startsWith(name))!
      .click(),
  );
const open = () => act(async () => root.render(createElement(AccountCategory)));

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  google.token = "token";
  calls.length = 0;
  joining.joinAccount.mockReset();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

describe("signed in", () => {
  it("shows moving and signing out as plain rows", async () => {
    await open();
    expect(host.textContent).toContain("Take your library and sync with you");
    expect(host.textContent).toContain("Your books stay on this device");
    await click("Move to another account");
    expect(host.textContent).toContain("moving");
  });

  it("signs out here only, and links to Google for removing all access", async () => {
    await open();
    await click("Sign out");
    expect(google.signOut).toHaveBeenCalled();
    expect(host.textContent).toContain("Signed out on this device");
    expect(host.textContent).toContain("Your 2 books");
    await click("Google permissions");
    expect(google.openPermissions).toHaveBeenCalled();
  });

  it("keeps everything stored here when signing out", async () => {
    const kept = {
      "readmax.places.v2": '[{"id":"p"}]',
      "readmax.settings": "{}",
      "readmax.sync.registers": '{"group.a":{"v":1,"at":1}}',
      "readmax.sync.seen": "{}",
      "readmax.sync.device": "pc",
      "readmax.books.origins": '{"a":1}',
    };
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
    await open();
    calls.length = 0;
    await click("Sign out");
    expect(Object.fromEntries(Object.entries(localStorage))).toMatchObject(
      kept,
    );
    // Reading the library is all it asks of the store: nothing is changed.
    expect(calls).toEqual(["stop uploads", "book_sync_library"]);
  });

  it("notes the account, so that coming back to it asks nothing", async () => {
    await open();
    expect(JSON.parse(localStorage.getItem("readmax.sync.joined")!)).toEqual({
      account: "me@x.com",
      at: 0,
    });
  });
});

describe("signing in", () => {
  it("fills the page with the question, then goes on with the answer", async () => {
    google.token = null;
    await open();
    let answered: Choice | null | undefined;
    joining.joinAccount.mockImplementation(async ({ choose }) => {
      answered = await choose(QUESTION);
      google.token = "token";
      return {
        kind: "joined",
        from: null,
        to: "new@x.com",
        choice: answered,
        why: "asked",
      };
    });
    await click("Sign in with Google");
    expect(host.textContent).toContain("Which library do you want to use?");
    expect(host.querySelector("[hidden]")).not.toBeNull();
    await click("Continue");
    expect(answered).toBe("combine");
    expect(host.textContent).not.toContain("Which library");
    expect(host.textContent).toContain("new@x.com");
  });

  it("says so when the account was empty", async () => {
    google.token = null;
    await open();
    joining.joinAccount.mockImplementation(async () => {
      google.token = "token";
      return {
        kind: "joined",
        from: null,
        to: "new@x.com",
        choice: "mine",
        why: "emptyAccount",
      };
    });
    await click("Sign in with Google");
    expect(host.textContent).toContain(
      "new@x.com was empty. Your library is being saved there.",
    );
  });

  it("stays signed out after Cancel, and when the page is left", async () => {
    google.token = null;
    await open();
    const answers: unknown[] = [];
    joining.joinAccount.mockImplementation(async ({ choose }) => {
      answers.push(await choose(QUESTION));
      return { kind: "cancelled" };
    });
    await click("Sign in with Google");
    await click("Cancel");
    expect(host.textContent).toContain("Sign in with Google");
    await click("Sign in with Google");
    await act(async () => root.render(null));
    expect(answers).toEqual([null, null]);
  });
});
