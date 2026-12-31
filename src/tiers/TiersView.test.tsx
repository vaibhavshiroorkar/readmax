// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  createTierList: vi.fn(async (name: string) => ({
    id: "new",
    name,
    rows: [],
  })),
  addToTierList: vi.fn(async () => 1),
  placeTierBook: vi.fn(async () => {}),
  removeFromTierList: vi.fn(async () => {}),
}));
vi.mock("./api", () => api);

import { book } from "../library/testing";
import type { TierBook, Tiers } from "./tiers";
import { TiersView } from "./TiersView";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no layout, so it has no scrolling.
Element.prototype.scrollIntoView = () => {};

const at = (hash: string, row: number | null): TierBook => ({
  list: "l1",
  hash,
  row,
  spot: 0,
  title: `Noted ${hash}`,
  author: null,
});
const tiers: Tiers = {
  lists: [
    {
      id: "l1",
      name: "Fantasy",
      rows: [
        { id: 1, name: "S", colour: 1 },
        { id: 2, name: "A", colour: 2 },
      ],
    },
  ],
  books: [at("aa", 1), at("bb", 1), at("gone", null)],
};
const books = [
  book({ hash: "aa", title: "Dune" }),
  book({ hash: "bb", title: "Emma" }),
  book({ hash: "cc", title: "Ulysses" }),
];

const onOpen = vi.fn();
const onList = vi.fn();
const said = vi.fn();
let unmount = () => {};

async function show(list: string | null, data = tiers) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () =>
    root.render(
      <TiersView
        tiers={data}
        list={data.lists.find((l) => l.id === list) ?? null}
        books={books}
        dir={{ cached: "", custom: "" }}
        change={async (run) => run()}
        say={said}
        onOpen={onOpen}
        onDetails={vi.fn()}
        onList={onList}
      />,
    ),
  );
}
const named = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
const press = (name: string) =>
  act(async () => {
    const button = named(name);
    if (!button) throw new Error(`no button "${name}"`);
    button.click();
  });

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  unmount();
  document.body.innerHTML = "";
});

it("lists the tier lists with their number of books, and opens one", async () => {
  await show(null);
  await press("Fantasy3 books");
  expect(onList).toHaveBeenCalledWith("l1");
});

it("makes a list and opens it", async () => {
  await show(null, { lists: [], books: [] });
  expect(document.body.textContent).toContain("No tier lists yet.");
  await press("New list");
  const input = document.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, "Read in 2026");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await press("Create list");
  expect(api.createTierList).toHaveBeenCalledWith("Read in 2026");
  expect(onList).toHaveBeenCalledWith("new");
});

it("ranks a book with a tap on a row", async () => {
  await show("l1");
  await press("Dune");
  expect(named("S")!.getAttribute("aria-pressed")).toBe("true");
  await press("A");
  expect(api.placeTierBook).toHaveBeenCalledWith("l1", "aa", 2, null);
});

it("does not move a book tapped into the row it is in", async () => {
  await show("l1");
  await press("Dune");
  await press("S");
  expect(api.placeTierBook).not.toHaveBeenCalled();
});

it("moves a book later in its row, but not past the ends", async () => {
  await show("l1");
  await press("Dune");
  expect(named("Earlier in the row")!.disabled).toBe(true);
  await press("Later in the row");
  expect(api.placeTierBook).toHaveBeenCalledWith("l1", "aa", 1, null);
});

it("opens a book, and takes one out of the list", async () => {
  await show("l1");
  await press("Dune");
  await press("Open book");
  expect(onOpen).toHaveBeenCalledWith(books[0]);
  await press("Emma");
  await press("Remove from this list");
  expect(api.removeFromTierList).toHaveBeenCalledWith("l1", "bb");
});

it("offers rows and Remove, but not Open, for a book that has left", async () => {
  await show("l1");
  await press("Noted gone, not in your library");
  expect(named("Open book")).toBeUndefined();
  expect(named("Remove from this list")).toBeDefined();
  await press("S");
  expect(api.placeTierBook).toHaveBeenCalledWith("l1", "gone", 1, null);
});

it("adds books, offering only those not in the list", async () => {
  await show("l1");
  await press("Add books");
  const options = [...document.querySelectorAll(".sheet-option")];
  expect(options.map((o) => o.textContent)).toEqual(["Ulysses"]);
  await press("Ulysses");
  await press("Done");
  expect(api.addToTierList).toHaveBeenCalledWith("l1", ["cc"]);
  expect(said).toHaveBeenCalledWith("Added 1 book to Fantasy.");
});

const order = () =>
  [...document.querySelectorAll("section")].map((s) =>
    s.getAttribute("aria-label"),
  );

it("shows Not ranked, with Add books, first while the list is empty", async () => {
  await show("l1", { ...tiers, books: [] });
  expect(order()).toEqual(["Not ranked", "S", "A"]);
  unmount();
  await show("l1");
  expect(order()).toEqual(["S", "A", "Not ranked"]);
});

it("scrolls to Not ranked after adding books, where they land", async () => {
  const scrolled: (string | null)[] = [];
  Element.prototype.scrollIntoView = function () {
    scrolled.push(this.getAttribute("aria-label"));
  };
  await show("l1");
  await press("Add books");
  await press("Ulysses");
  await press("Done");
  expect(scrolled).toEqual(["Not ranked"]);
});
