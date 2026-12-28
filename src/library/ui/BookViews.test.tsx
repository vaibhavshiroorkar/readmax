// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { bookSections } from "../grouping";
import { HOLD_MS } from "../drag";
import { groupTiles, groupTree } from "../groupTree";
import { book, shelf } from "../testing";
import { BookGrid } from "./BookGrid";
import { BookViews } from "./BookViews";
import type { LibraryView } from "./useLibraryView";

// jsdom has no ResizeObserver (the grid's motion watches its size).
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function renderSections() {
  const loose = book({ title: "Loose", tags: ["Light Novels"] });
  const vol = book({ title: "Vol 1", tags: ["Light Novels"], shelves: [1] });
  const tree = groupTree([shelf(1, "Re:Zero"), shelf(2, "Empty")]);
  const tiles = groupTiles(tree, [loose, vol]);
  const lv = {
    books: [loose, vol],
    view: { kind: "all" },
    node: null,
    tree,
    search: "",
    sort: "manual",
    reorder: vi.fn(),
    openGroup: vi.fn(),
    shown: [loose],
    tiles,
    looseTiles: tiles.filter((t) => t.count === 0),
    sections: bookSections([loose], "tags", [], tiles),
    visible: [loose.hash],
  } as unknown as LibraryView;
  const host = document.createElement("div");
  host.className = "lib-main";
  document.body.append(host);
  const root = createRoot(host);
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  act(() => {
    root.render(
      <BookViews
        lv={lv}
        dir={{ cached: "", custom: "" }}
        onOpen={onOpen}
        onDetails={vi.fn()}
        selected={new Set()}
        onSelect={onSelect}
        onGroupMenu={vi.fn()}
        run={vi.fn()}
      />,
    );
  });
  return { host, root, loose, onSelect, onOpen };
}

it("selects once when a touch hold ends without a drag", () => {
  vi.useFakeTimers();
  const { host, root, loose, onSelect, onOpen } = renderSections();
  const cover = host.querySelector<HTMLButtonElement>(
    "[data-book] .book-cover",
  )!;
  const touch = (type: string) =>
    cover.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType: "touch",
        isPrimary: true,
        button: 0,
      }),
    );
  act(() => {
    touch("pointerdown");
    vi.advanceTimersByTime(HOLD_MS);
    touch("contextmenu");
  });
  expect(onSelect).not.toHaveBeenCalled();
  act(() => {
    touch("pointerup");
    cover.click();
  });
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(loose, null);
  expect(onOpen).not.toHaveBeenCalled();
  act(() => root.unmount());
});

it("shows a group tile inside its section, and an empty group above", () => {
  const { host, root } = renderSections();
  const section = host.querySelector('section[aria-label="Light Novels"]');
  expect(section?.querySelector('[data-tile="Re:Zero"]')).not.toBeNull();
  const empty = host.querySelector('[data-tile="Empty"]');
  expect(empty).not.toBeNull();
  expect(empty?.closest("section")).toBeNull();
  expect(host.querySelectorAll('[data-tile="Re:Zero"]')).toHaveLength(1);
  act(() => root.unmount());
});

it("right-click selects a book and a title click still opens details", () => {
  const entry = book({ title: "Dune" });
  const onDetails = vi.fn(),
    onSelect = vi.fn(),
    onOpen = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <BookGrid
        books={[entry]}
        dir={{ cached: "", custom: "" }}
        onOpen={onOpen}
        onDetails={onDetails}
        onSelect={onSelect}
        order={[entry.hash]}
        selected={new Set()}
        longPressDrags
      />,
    ),
  );
  expect(host.querySelector(".book-details-btn")).toBeNull();
  const cover = host.querySelector<HTMLButtonElement>(".book-cover")!;
  const menu = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    button: 2,
  });
  act(() => {
    cover.dispatchEvent(menu);
  });
  expect(menu.defaultPrevented).toBe(true);
  expect(onSelect).toHaveBeenCalledWith(entry, null);
  expect(onDetails).not.toHaveBeenCalled();
  expect(onOpen).not.toHaveBeenCalled();
  act(() => host.querySelector<HTMLButtonElement>(".book-text")!.click());
  expect(onDetails).toHaveBeenCalledWith(entry);
  act(() => cover.click());
  expect(onOpen).toHaveBeenCalledWith(entry);
});

/** A grid of one started and one unstarted book; returns their labels. */
function progressLabels(showProgress?: boolean) {
  const started = book({ title: "Dune", progress: 0.424 });
  const fresh = book({ title: "Emma" });
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <BookGrid
        books={[started, fresh]}
        dir={{ cached: "", custom: "" }}
        onOpen={vi.fn()}
        onDetails={vi.fn()}
        order={[]}
        selected={new Set()}
        showProgress={showProgress}
      />,
    ),
  );
  return [...host.querySelectorAll("[data-book]")].map(
    (li) => li.querySelector(".progress-pct")?.textContent ?? null,
  );
}

// The user (2026-12-21): "Show progress % (optionally disable)."
it("labels a started book with its percent read, and only that one", () => {
  expect(progressLabels()).toEqual(["42%", null]);
});

it("shows no progress when the setting is off", () => {
  expect(progressLabels(false)).toEqual([null, null]);
});

/** What the tile of `b` shows over its cover, as a screen reader says it. */
function tileSigns(b: Parameters<typeof book>[0], showProgress = true) {
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <BookGrid
        books={[book(b)]}
        dir={{ cached: "", custom: "" }}
        onOpen={vi.fn()}
        onDetails={vi.fn()}
        order={[]}
        selected={new Set()}
        showProgress={showProgress}
      />,
    ),
  );
  return {
    signs: [
      ...host.querySelectorAll('.book-cover [aria-label]:not([aria-label=""])'),
    ].map((e) => e.getAttribute("aria-label")),
    text: host.querySelector(".book-cover .progress-pct")?.textContent ?? null,
  };
}

it("shows one quiet sign for a mark, in place of the progress", () => {
  const half = { title: "Dune", progress: 0.4 };
  expect(tileSigns({ ...half, readMark: "finished" })).toEqual({
    signs: ["Finished"],
    text: null,
  });
  expect(tileSigns({ title: "Emma", readMark: "toRead" }).signs).toEqual([
    "To read",
  ]);
  expect(tileSigns(half).signs).toEqual(["40% read"]);
});

it("keeps marks when the percent read is off", () => {
  expect(tileSigns({ title: "Dune", readMark: "toRead" }, false).signs).toEqual(
    ["To read"],
  );
});

it("shows a heart on a favourite, next to its mark or percent", () => {
  const host = document.createElement("div");
  document.body.append(host);
  act(() =>
    createRoot(host).render(
      <BookGrid
        books={[
          book({ favourite: true, readMark: "finished" }),
          book({ favourite: true, progress: 0.5 }),
          book({}),
        ]}
        dir={{ cached: "", custom: "" }}
        onOpen={vi.fn()}
        onDetails={vi.fn()}
        order={[]}
        selected={new Set()}
      />,
    ),
  );
  const tiles = [...host.querySelectorAll("[data-book]")].map((tile) =>
    [".fav-heart", ".read-mark", ".progress-pct"].filter((c) =>
      tile.querySelector(c),
    ),
  );
  expect(tiles).toEqual([
    [".fav-heart", ".read-mark"],
    [".fav-heart", ".progress-pct"],
    [],
  ]);
});
