// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sync = vi.hoisted(() => ({ syncNow: vi.fn(async () => {}) }));
const books = vi.hoisted(() => ({ bookSyncNow: vi.fn(async () => {}) }));
vi.mock("../sync/sync", () => sync);
vi.mock("../sync/books/bookSync", () => books);
vi.mock("../sync/useSync", () => ({ useSyncStatus: () => ({}) }));
vi.mock("@tauri-apps/api/core", () => ({
  // "gone" was deleted here since.
  invoke: async () => ({ books: [{ hash: "a" }, { hash: "b" }] }),
}));

import { readKeptOut } from "../sync/keptOut";
import { KeptApart } from "./KeptApart";

let root: Root;
let host: HTMLElement;
const side = { books: [], keys: [], places: [] };
const show = async (kept: object) => {
  localStorage.setItem(
    "readmax.sync.keptOut",
    JSON.stringify({ here: side, there: side, ...kept }),
  );
  await act(async () => root.render(createElement(KeptApart)));
};
const press = (name: string) =>
  act(async () =>
    [...host.querySelectorAll("button")]
      .find((b) => b.textContent === name)!
      .click(),
  );

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("shows nothing when nothing stays apart", async () => {
  await show({});
  expect(host.textContent).toBe("");
});

it("adds the books kept here to the account when asked", async () => {
  await show({ here: { ...side, books: ["a", "b", "gone"] } });
  expect(host.textContent).toContain("2 books are only on this device.");
  await press("Add them to the account");
  expect(readKeptOut(localStorage).here).toEqual(side);
  expect(sync.syncNow).toHaveBeenCalledOnce();
  expect(books.bookSyncNow).toHaveBeenCalledOnce();
  expect(host.textContent).toBe("");
});

it("brings the account's books here when asked", async () => {
  await show({ there: { ...side, books: ["x"] } });
  expect(host.textContent).toContain("1 book is only in the account.");
  await press("Bring it here");
  expect(readKeptOut(localStorage).there).toEqual(side);
});

it("names groups and places when no book stays apart", async () => {
  await show({ there: { ...side, keys: ["group.a"] } });
  expect(host.textContent).toContain(
    "Some groups, places or tier lists are only in the account.",
  );
});

it("names tier lists when only they stay apart", async () => {
  await show({ here: { ...side, keys: ["tierList.a", "tierBook.a|x"] } });
  expect(host.textContent).toContain(
    "Some groups, places or tier lists are only on this device.",
  );
});

it("says nothing of a setting the account has and this device lacks", async () => {
  await show({ there: { ...side, keys: ["library.sort"] } });
  expect(host.textContent).toBe("");
});
