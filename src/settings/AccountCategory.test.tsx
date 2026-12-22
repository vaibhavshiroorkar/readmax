// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const google = vi.hoisted(() => ({
  accessToken: vi.fn(async () => "token"),
  whoAmI: vi.fn(async () => "me@x.com"),
  signOut: vi.fn(async () => {}),
  openPermissions: vi.fn(async () => {}),
}));
vi.mock("../account/google", () => google);
vi.mock("../sync/sync", () => ({ syncNow: async () => {} }));
vi.mock("../sync/useSync", () => ({ useSyncStatus: () => ({}) }));
vi.mock("../sync/books/bookSync", () => ({ setBookSyncOn: () => {} }));
vi.mock("./SyncSection", () => ({ SyncSection: () => null }));
vi.mock("./SwitchAccount", () => ({ SwitchAccount: () => null }));

import { AccountCategory } from "./AccountCategory";

let root: Root;
let host: HTMLElement;
const click = (name: string) =>
  act(async () =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent === name)!
      .click(),
  );

beforeEach(async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(createElement(AccountCategory)));
});
afterEach(() => act(() => root.unmount()));

it("signs out here only, and links to Google for removing all access", async () => {
  await click("Sign out");
  expect(google.signOut).toHaveBeenCalled();
  expect(host.textContent).toContain("Signed out on this device");
  await click("Google permissions");
  expect(google.openPermissions).toHaveBeenCalled();
});
