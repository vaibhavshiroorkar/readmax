// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const google = vi.hoisted(() => ({
  accessToken: vi.fn(async () => "old-token"),
  whoAmI: vi.fn(async (t: string) =>
    t === "old-token" ? "old@x.com" : "new@x.com",
  ),
  beginSwitch: vi.fn(async () => "new-token"),
  commitSwitch: vi.fn(async () => {}),
  cancelSwitch: vi.fn(async () => {}),
  cancelSignIn: vi.fn(async () => {}),
}));
const drive = vi.hoisted(() => {
  const files: Record<string, { name: string; id: string }[]> = {
    "old-token": [],
    "new-token": [{ id: "t", name: "library-tablet.json" }],
  };
  return {
    files,
    listAll: vi.fn(async (t: string) =>
      files[t].map((f) => ({ ...f, modifiedTime: "" })),
    ),
    download: vi.fn(async () => "{}"),
    create: vi.fn(async () => "id"),
    update: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
  };
});
const books = vi.hoisted(() => ({
  waiting: 0,
  error: null as string | null,
  setBookSyncOn: vi.fn(),
}));
const sync = vi.hoisted(() => ({ accountSwitched: vi.fn() }));

vi.mock("../account/google", () => google);
vi.mock("../sync/drive", () => drive);
vi.mock("../sync/books/bookSync", () => ({
  bookSyncNow: async () => {},
  bookSyncStatus: () => ({ error: books.error }),
  booksOnlyInDrive: async () => books.waiting,
  setBookSyncOn: books.setBookSyncOn,
}));
vi.mock("../sync/sync", () => ({
  syncNow: async () => {},
  syncStatus: () => ({ error: null }),
  deviceId: () => "pc",
  accountSwitched: sync.accountSwitched,
}));
vi.mock("../ui/platform", () => ({ isAndroid: false }));

import { syncHeld } from "../sync/hold";
import { mergeQuestion, SwitchAccount } from "./SwitchAccount";

let root: Root;
let host: HTMLElement;
const onSwitched = vi.fn();

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  books.waiting = 0;
  books.error = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      createElement(SwitchAccount, {
        current: "old@x.com",
        movedTo: null,
        onSwitched,
      }),
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label,
  );
  if (!button) throw new Error(`No ${label} button in: ${host.textContent}`);
  await act(async () => {
    button.click();
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("the switch card", () => {
  it("asks before merging, and Cancel keeps the old account", async () => {
    await click("Switch account");
    await click("Choose account");
    expect(host.textContent).toContain(mergeQuestion("new@x.com", 1));
    await click("Cancel");
    expect(google.cancelSwitch).toHaveBeenCalledOnce();
    expect(google.commitSwitch).not.toHaveBeenCalled();
    expect(drive.create).not.toHaveBeenCalled();
    expect(onSwitched).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Switch account");
  });

  it("moves on Merge and turns book sync on for the new account", async () => {
    await click("Switch account");
    await click("Choose account");
    await click("Merge");
    expect(google.commitSwitch).toHaveBeenCalledOnce();
    expect(books.setBookSyncOn).toHaveBeenCalledWith(true);
    expect(sync.accountSwitched).toHaveBeenCalledOnce();
    expect(onSwitched).toHaveBeenCalledWith("new@x.com");
    expect(host.textContent).toContain("Moving your library to new@x.com");
  });

  it("says when books are still only in the old Drive", async () => {
    books.waiting = 2;
    await click("Switch account");
    await click("Choose account");
    expect(host.textContent).toContain(
      "2 books are still only in your old Drive.",
    );
    expect(google.beginSwitch).not.toHaveBeenCalled();
    await click("Wait");
    expect(google.beginSwitch).not.toHaveBeenCalled();
  });
});

describe("the switch card, when things go otherwise", () => {
  it("stops before the picker when the last sync fails", async () => {
    books.error = "Offline.";
    await click("Switch account");
    await click("Choose account");
    expect(host.textContent).toContain("Could not finish syncing first.");
    expect(google.beginSwitch).not.toHaveBeenCalled();
  });

  it("holds sync during the question, and leaving the page cancels", async () => {
    await click("Switch account");
    await click("Choose account");
    expect(syncHeld()).toBe(true);
    await act(async () => {
      root.render(null);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(google.cancelSwitch).toHaveBeenCalledOnce();
    expect(google.commitSwitch).not.toHaveBeenCalled();
    expect(syncHeld()).toBe(false);
  });
});

describe("mergeQuestion", () => {
  it("counts devices in words", () => {
    expect(mergeQuestion("a@b.c", 2)).toMatch(/from 2 devices\./);
    expect(mergeQuestion("a@b.c", 1)).toMatch(/from 1 device\./);
  });
});
