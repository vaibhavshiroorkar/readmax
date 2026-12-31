// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { book, shelf } from "../testing";
import { groupTree } from "../groupTree";
import type { ReadMark } from "../books";
import {
  changeShelves,
  renameBook,
  setFavourite,
  setReadMark,
} from "../library";
import { addPlace, type Place } from "../places";
import { getPlaces, replacePlaces } from "../placesStore";

const deleteBook = vi.fn<(hash: string) => Promise<void>>(
  async () => undefined,
);
vi.mock("../library", () => ({
  deleteBook: (hash: string) => deleteBook(hash),
  changeShelves: vi.fn(),
  renameBook: vi.fn(),
  setReadMark: vi.fn(),
  setFavourite: vi.fn(),
  createShelf: vi.fn(),
}));
vi.mock("../../sync/books/bookSync", () => ({ bookSyncSoon: vi.fn() }));

const { SelectionBar } = await import("./SelectionBar");

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

const TIER_LIST = { id: "l1", name: "Fantasy", rows: [] };

function show(
  hashes: string[],
  memberships: number[] = [],
  inGroup = false,
  place: Place | null = null,
  readMark: ReadMark | null = null,
  favourites: string[] = [],
) {
  const onDetails = vi.fn();
  const fiction = shelf(1, "Fiction");
  const run = vi.fn<(change: () => Promise<void>, done: string) => void>(
    (change) => void change(),
  );
  const say = vi.fn<(text: string) => void>();
  const onTierList = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <SelectionBar
        selected={hashes.map((hash) =>
          book({
            hash,
            title: "Dune",
            shelves: memberships,
            readMark,
            favourite: favourites.includes(hash),
          }),
        )}
        onDetails={onDetails}
        visible={hashes}
        shelf={inGroup ? fiction : null}
        tree={groupTree([fiction, shelf(2, "Favorites")])}
        onSelectAll={vi.fn()}
        onCancel={vi.fn()}
        run={run}
        org={{
          changeShelves,
          createShelf: vi.fn(),
          renameGroup: vi.fn(),
          deleteGroup: vi.fn(),
          orderGroups: vi.fn(),
        }}
        place={place}
        path={inGroup ? "Fiction" : null}
        say={say}
        tierLists={[TIER_LIST]}
        onTierList={onTierList}
      />,
    ),
  );
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent === label,
    );
  return { button, run, onDetails, say, onTierList };
}

// The user (2026-12-21): "Remove inside a sub-library should only remove
// from there."
describe("removing inside a place", () => {
  const place = (): Place => ({
    ...addPlace([], "Mine", 1)[0],
    books: ["a", "b"],
    folders: [{ path: "Fiction", books: ["a"] }],
  });

  it("takes the books out of the place's top level only, without asking", () => {
    const p = place();
    replacePlaces([p]);
    const { button, run, say } = show(["b"], [], false, p);
    act(() => button("Remove")!.click());
    expect(deleteBook).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(getPlaces()[0]).toMatchObject({
      books: ["a"],
      folders: [{ path: "Fiction", books: ["a"] }],
    });
    expect(say).toHaveBeenCalledWith("Took 1 book out of Mine.");
  });

  it("takes the books out of the place's group on screen only", () => {
    const p = place();
    replacePlaces([p]);
    const { button, say } = show(["a"], [1], true, p);
    act(() => button("Remove")!.click());
    expect(deleteBook).not.toHaveBeenCalled();
    expect(getPlaces()[0]).toMatchObject({
      books: ["a", "b"],
      folders: [{ path: "Fiction", books: [] }],
    });
    expect(say).toHaveBeenCalledWith("Took 1 book out of Fiction.");
  });
});

// The user (2026-12-17): "Allow me to delete multiple if I select multiple,
// flexibility should always exist".
it("adds the selected books to a tier list, or to a new one", () => {
  const { button, onTierList } = show(["a", "b"]);
  act(() =>
    document
      .querySelector<HTMLButtonElement>('[aria-label="More actions"]')!
      .click(),
  );
  act(() => button("Add to a tier list")!.click());
  act(() => button("Fantasy")!.click());
  expect(onTierList).toHaveBeenCalledWith(TIER_LIST, ["a", "b"]);
});

describe("removing selected books", () => {
  it("offers Remove from library for several books, and asks first", async () => {
    const { button, run } = show(["a", "b", "c"]);
    act(() => button("Remove")!.click());
    expect(document.body.textContent).toContain(
      "Remove these 3 books and their reading progress from Readmax?",
    );
    expect(deleteBook).not.toHaveBeenCalled();
    await act(async () => button("Remove 3 books")!.click());
    expect(deleteBook.mock.calls.map(([h]) => h)).toEqual(["a", "b", "c"]);
    expect(run.mock.calls[0][1]).toBe("Removed 3 books.");
  });

  it("removes nothing on Cancel", () => {
    const { button } = show(["a", "b"]);
    act(() => button("Remove")!.click());
    act(() => button("Cancel")!.click());
    expect(deleteBook).not.toHaveBeenCalled();
  });
});

it("shows four single-book actions and disables Ungroup for a loose book", () => {
  const { button, onDetails } = show(["a"]);
  expect(
    [...document.querySelectorAll('[role="toolbar"] button')].map(
      (b) => b.textContent,
    ),
  ).toEqual(["Rename", "Ungroup", "Remove", "More info"]);
  expect(button("Ungroup")!.disabled).toBe(true);
  act(() => button("More info")!.click());
  expect(onDetails).toHaveBeenCalledWith("a");
});

it("edits the display title without dropping slashes", () => {
  const { button } = show(["a"]);
  act(() => button("Rename")!.click());
  const input = document.querySelector("input")!;
  expect(input.value).toBe("Dune");
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!;
  act(() => {
    set.call(input, " Arrakis / Dune ");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => button("Save")!.click());
  expect(renameBook).toHaveBeenCalledWith("a", "Arrakis / Dune");
});

it("ungroups only from the current group for a bulk selection", () => {
  const { button } = show(["a", "b"], [1, 2], true);
  expect(button("Rename")).toBeUndefined();
  expect(button("More info")).toBeUndefined();
  act(() => button("Ungroup")!.click());
  expect(changeShelves).toHaveBeenCalledWith(["a", "b"], null, 1);
  expect(deleteBook).not.toHaveBeenCalled();
});

it("asks which group to leave outside a group", () => {
  const { button } = show(["a"], [1, 2]);
  act(() => button("Ungroup")!.click());
  expect(changeShelves).not.toHaveBeenCalled();
  act(() => button("Favorites")!.click());
  expect(changeShelves).toHaveBeenCalledWith(["a"], null, 2);
});

const openMore = () =>
  act(() =>
    document
      .querySelector<HTMLButtonElement>('[aria-label="More actions"]')!
      .click(),
  );

it("marks every selected book from the header", () => {
  const { button, run } = show(["a", "b"]);
  openMore();
  expect(button("Clear mark")).toBeUndefined();
  act(() => button("Mark as Finished")!.click());
  expect(setReadMark).toHaveBeenCalledWith(["a", "b"], "finished");
  expect(run.mock.calls[0][1]).toBe("Marked 2 books as Finished.");
});

it("clears the marks of selected books that have one", () => {
  const { button, run } = show(["a"], [], false, null, "toRead");
  openMore();
  act(() => button("Clear mark")!.click());
  expect(setReadMark).toHaveBeenCalledWith(["a"], null);
  expect(run.mock.calls[0][1]).toBe("Cleared the mark on 1 book.");
});

it("keeps group and place actions available from the header", () => {
  const { button } = show(["a"], [1], true);
  openMore();
  for (const label of ["Add to group", "Move to group", "Add to a place"])
    expect(button(label)).toBeDefined();
});

describe("favourites", () => {
  it("adds every selected book", () => {
    const { button, run } = show(["a", "b"]);
    openMore();
    expect(button("Remove from favourites")).toBeUndefined();
    act(() => button("Add to favourites")!.click());
    expect(setFavourite).toHaveBeenCalledWith(["a", "b"], true);
    expect(run.mock.calls[0][1]).toBe("Added 2 books to favourites.");
  });

  it("takes them out", () => {
    const { button, run } = show(["a"], [], false, null, null, ["a"]);
    openMore();
    expect(button("Add to favourites")).toBeUndefined();
    act(() => button("Remove from favourites")!.click());
    expect(setFavourite).toHaveBeenCalledWith(["a"], false);
    expect(run.mock.calls[0][1]).toBe("Removed 1 book from favourites.");
  });

  it("offers both for a mixed selection, and counts only what changes", () => {
    const { button, run } = show(["a", "b", "c"], [], false, null, null, ["a"]);
    openMore();
    expect(button("Remove from favourites")).toBeDefined();
    act(() => button("Add to favourites")!.click());
    expect(setFavourite).toHaveBeenCalledWith(["b", "c"], true);
    expect(run.mock.calls[0][1]).toBe("Added 2 books to favourites.");
  });
});
