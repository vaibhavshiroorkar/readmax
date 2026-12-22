// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const joining = vi.hoisted(() => ({ joinAccount: vi.fn() }));
const books = vi.hoisted(() => ({
  waiting: 0,
  error: null as string | null,
}));
vi.mock("@tauri-apps/plugin-log", () => ({ error: async () => {} }));
vi.mock("../account/google", () => ({ cancelSignIn: async () => {} }));
vi.mock("../sync/books/bookSync", () => ({
  bookSyncNow: async () => {},
  bookSyncStatus: () => ({ error: books.error }),
  booksOnlyInDrive: async () => books.waiting,
}));
vi.mock("../sync/sync", () => ({
  syncNow: async () => {},
  syncStatus: () => ({ error: null }),
}));
vi.mock("./joinAccount", () => joining);
vi.mock("../ui/platform", () => ({ isAndroid: false }));

import { SwitchAccount } from "./SwitchAccount";

let root: Root;
let host: HTMLElement;
const onDone = vi.fn();
const choose = vi.fn();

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
      createElement(SwitchAccount, { current: "old@x.com", choose, onDone }),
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

describe("the move card", () => {
  it("hands the page the question and the result", async () => {
    const result = { kind: "cancelled" };
    joining.joinAccount.mockResolvedValue(result);
    await click("Choose account");
    expect(joining.joinAccount).toHaveBeenCalledWith(
      expect.objectContaining({ choose }),
    );
    expect(onDone).toHaveBeenCalledExactlyOnceWith(result);
  });

  it("says when books are still only in the old Drive", async () => {
    books.waiting = 2;
    await click("Choose account");
    expect(host.textContent).toContain(
      "2 books are still only in your old Drive.",
    );
    await click("Wait");
    expect(joining.joinAccount).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("stops before the picker when the last sync fails", async () => {
    books.error = "Offline.";
    await click("Choose account");
    expect(host.textContent).toContain("Could not finish syncing first.");
    expect(joining.joinAccount).not.toHaveBeenCalled();
  });

  it("shows why a move failed", async () => {
    joining.joinAccount.mockRejectedValue(new Error("Get only"));
    await click("Choose account");
    expect(host.textContent).toContain("Get only");
    expect(onDone).not.toHaveBeenCalled();
  });
});
