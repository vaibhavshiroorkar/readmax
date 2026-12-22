// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HOLD_MS } from "../drag";
import { groupTiles, groupTree } from "../groupTree";
import { book, shelf } from "../testing";
import { GroupTiles } from "./GroupTile";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  // A hold leaves a click guard that a timer removes (swallowClick.ts).
  if (vi.isFakeTimers()) vi.runOnlyPendingTimers();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function show(
  onMenu: (path: string) => void,
  onOpen = vi.fn(),
  longPressDrags = false,
) {
  const host = document.createElement("ul");
  document.body.append(host);
  const tiles = groupTiles(groupTree([shelf(1, "Fiction")]), [
    book({ title: "Dune", shelves: [1] }),
  ]);
  act(() => {
    createRoot(host).render(
      <GroupTiles
        tiles={tiles}
        dir={{ cached: "", custom: "" }}
        onOpen={onOpen}
        onMenu={onMenu}
        longPressDrags={longPressDrags}
      />,
    );
  });
  return host.querySelector<HTMLButtonElement>(
    '[data-group="Fiction"] .book-cover',
  )!;
}

/** jsdom has no PointerEvent; React reads only the type and these fields. */
function pointer(el: Element, type: string, pointerType = "touch") {
  const e = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 10 });
  Object.defineProperty(e, "pointerType", { value: pointerType });
  act(() => {
    el.dispatchEvent(e);
  });
}

describe("holding a group tile", () => {
  // Found on the emulator (0.4.19 work): Android fires no contextmenu on a
  // long-press over plain text, so the menu never opened there.
  it("opens its menu after a still touch", () => {
    vi.useFakeTimers();
    const onMenu = vi.fn();
    const item = show(onMenu);
    pointer(item, "pointerdown");
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
    });
    expect(onMenu).toHaveBeenCalledWith("Fiction");
  });

  it("does not open it on a short tap, which opens the group", () => {
    vi.useFakeTimers();
    const onMenu = vi.fn();
    const onOpen = vi.fn();
    const item = show(onMenu, onOpen);
    pointer(item, "pointerdown");
    pointer(item, "pointerup");
    act(() => {
      vi.advanceTimersByTime(HOLD_MS);
      item.click();
    });
    expect(onMenu).not.toHaveBeenCalled();
    expect(onOpen).toHaveBeenCalledWith("Fiction");
  });

  // While tiles can be dragged, a still touch lifts the tile first; the
  // drag hook opens the menu if it does not move (useBookDrag "select").
  it("leaves a touch to the drag while tiles can be dragged", () => {
    vi.useFakeTimers();
    const onMenu = vi.fn();
    const item = show(onMenu, vi.fn(), true);
    pointer(item, "pointerdown");
    act(() => {
      vi.advanceTimersByTime(HOLD_MS * 3);
    });
    expect(onMenu).not.toHaveBeenCalled();
    expect(item.closest("li")?.dataset.tile).toBe("Fiction");
  });

  it("opens it on a right-click", () => {
    const onMenu = vi.fn();
    const item = show(onMenu);
    act(() => {
      item.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    });
    expect(onMenu).toHaveBeenCalledTimes(1);
  });
});

describe("a group tile", () => {
  it("names the group and counts its books", () => {
    const item = show(vi.fn());
    expect(item.getAttribute("aria-label")).toBe("Open group Fiction, 1 book");
    expect(item.querySelectorAll(".group-mosaic .cover")).toHaveLength(1);
  });
});

describe("the group tile mosaic", () => {
  // The user (2026-12-16): "fix alignment". A group with fewer than four
  // books left holes in the 2 by 2 grid; empty places keep the grid whole.
  it("always has four places, empty ones marked", () => {
    const cover = show(vi.fn());
    const places = cover.querySelectorAll(".group-mosaic-grid > *");
    expect(places).toHaveLength(4);
    expect(cover.querySelectorAll(".group-mosaic-empty")).toHaveLength(3);
  });
});

/** A Fiction tile holding `n` books. */
function tileWith(n: number) {
  const host = document.createElement("ul");
  document.body.append(host);
  const books = Array.from({ length: n }, (_, i) =>
    book({ title: `Book ${i}`, shelves: [1] }),
  );
  const tiles = groupTiles(groupTree([shelf(1, "Fiction")]), books);
  act(() => {
    createRoot(host).render(
      <GroupTiles
        tiles={tiles}
        dir={{ cached: "", custom: "" }}
        onOpen={vi.fn()}
        onMenu={vi.fn()}
      />,
    );
  });
  return host.querySelector(".group-mosaic-grid")!;
}

describe("a group of more than four", () => {
  // The user (2026-12-21): "Show number of books instead of 4th preview,
  // like Google tabs show +2."
  it("shows three covers and the count of the rest", () => {
    const grid = tileWith(7);
    expect(grid.querySelectorAll(".cover")).toHaveLength(3);
    expect(grid.querySelector(".group-mosaic-more")?.textContent).toBe("+4");
    expect(grid.children).toHaveLength(4);
  });

  it("keeps four covers for a group of exactly four", () => {
    const grid = tileWith(4);
    expect(grid.querySelectorAll(".cover")).toHaveLength(4);
    expect(grid.querySelector(".group-mosaic-more")).toBeNull();
  });
});

// The user (2026-12-22): "remove for example 7 books since it says +4
// already in groups". Up to four, every cover shows, so no tile has a count
// under its name; a screen reader still hears it.
describe("the count of a group's books", () => {
  it.each([2, 4, 7])("is not written under a group of %i", (n) => {
    const tile = tileWith(n).closest("li")!;
    expect(tile.querySelector(".book-text")?.textContent).toBe("Fiction");
    expect(tile.querySelector(".book-cover")?.getAttribute("aria-label")).toBe(
      `Open group Fiction, ${n} books`,
    );
  });
});
