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
