// Dragging a book onto a book, a group tile or the "Move up a level" bar,
// and a group tile onto a tile, a parent level or that bar. The rules live
// in ../drag.ts; this wires them to pointer events. The cover copy and the
// target ring are set on the DOM directly, so a pointer move does not
// render the grid again.
import { useEffect, useRef, useState } from "react";
import {
  bookDrop,
  dropPlan,
  HOLD_MS,
  press,
  SELECT_MS,
  step,
  tileDrop,
  type Gesture,
  type GestureEvent,
  type Target,
} from "../drag";
import type { GroupNode } from "../groupTree";
import type { Organizer } from "../organizer";
import { reducedMotion } from "../../ui/presence";
import { swallowNextClick } from "../../ui/swallowClick";
import { dropBooks, dropTile, orderTile } from "./dropActions";
import type { RunChange } from "./GroupMenu";

interface Options {
  /** False while searching or selecting, and in groupings from metadata. */
  enabled: boolean;
  /** The opened group, or null at the top level. */
  from: GroupNode | null;
  tree: GroupNode[];
  reorder?: (hash: string, target: string, after: boolean) => void;
  title: (hash: string) => string;
  onSelect: (hash: string) => void;
  /** A tile held still on the phone: its options. */
  onTileMenu: (path: string) => void;
  run: RunChange;
  /** Where drops land: the library's groups, or a place's own. */
  org: Organizer;
}

export interface BookDrag {
  /** What is being dragged, if anything: the up bar shows. */
  dragging: "book" | "tile" | null;
}

/** Near the top or bottom edge, in px, the page scrolls while dragging. */
const EDGE = 64;
const MAX_SCROLL = 14;

const DROP_TARGETS = "[data-book], [data-group], [data-drop-up]";
const SOURCES = ".lib-main [data-book], .lib-main [data-tile]";

export function useBookDrag(options: Options): BookDrag {
  const [dragging, setDragging] = useState<BookDrag["dragging"]>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!options.enabled) return;
    let g: Gesture | null = null;
    let source: HTMLElement | null = null;
    let timer = 0;
    let frame = 0;
    let ghost: HTMLElement | null = null;
    let over: { el: HTMLElement; target: Target; after?: boolean } | null =
      null;
    let at = { x: 0, y: 0 };

    const hash = () => source?.dataset.book ?? "";
    /** The group being dragged, when the source is a tile. */
    const tile = () => source?.dataset.tile;

    function hit(x: number, y: number): typeof over {
      const el = document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>(DROP_TARGETS);
      if (!el) return null;
      if (el.dataset.dropUp !== undefined)
        return { el, target: { kind: "up" } as const };
      if (el.dataset.group) {
        const target = { kind: "group", path: el.dataset.group } as const;
        // A book goes into the whole tile, and anything into a path level.
        if (tile() === undefined || el.dataset.tile === undefined)
          return { el, target };
        // A tile on a tile: the middle nests it, the edges order it.
        const cover = el.querySelector(".book-cover");
        // With sections, the same group can have a tile in each of them.
        if (el.dataset.tile === tile() || !cover) return null;
        const zone = bookDrop(cover.getBoundingClientRect(), x, y, true);
        return zone === "group"
          ? { el, target }
          : { el, target, after: zone === "after" };
      }
      // A group dropped on a book does nothing.
      if (tile() !== undefined) return null;
      const cover = el.querySelector(".book-cover");
      const other = el.dataset.book;
      if (!cover || !other || other === hash()) return null;
      // Manual order moves a book only within its own section.
      const manual =
        latest.current.reorder !== undefined &&
        source?.closest("[data-book-section]") ===
          el.closest("[data-book-section]");
      const zone = bookDrop(cover.getBoundingClientRect(), x, y, manual);
      if (!zone) return null;
      const target = { kind: "book", hash: other } as const;
      return zone === "group"
        ? { el, target }
        : { el, target, after: zone === "after" };
    }

    function aim() {
      const next = hit(at.x, at.y);
      if (next?.el === over?.el && next?.after === over?.after) return;
      if (over) delete over.el.dataset.dropOver;
      over = next;
      if (over)
        over.el.dataset.dropOver =
          over.after === undefined ? "" : over.after ? "after" : "before";
    }

    function showGhost() {
      // A tile's whole mosaic; it comes before the covers inside it.
      const cover = source?.querySelector(".group-mosaic, .cover");
      if (!cover) return;
      const r = cover.getBoundingClientRect();
      ghost = document.createElement("div");
      ghost.className = "drag-ghost";
      ghost.style.width = `${r.width * 0.7}px`;
      ghost.append(cover.cloneNode(true));
      document.body.append(ghost);
      moveGhost();
    }

    function moveGhost() {
      if (!ghost) return;
      const w = ghost.offsetWidth;
      // Above the finger, so the target under it stays visible.
      ghost.style.translate = `${at.x - w / 2}px ${at.y - w * 1.6}px`;
    }

    /** Scrolls while the pointer is near an edge, below the up bar. */
    function scrollEdges() {
      const bar = document.querySelector("[data-drop-up]");
      const top = (bar?.getBoundingClientRect().bottom ?? 0) + EDGE;
      const bottom = window.innerHeight - EDGE;
      const by =
        at.y < top && at.y > top - EDGE
          ? -Math.ceil(((top - at.y) / EDGE) * MAX_SCROLL)
          : at.y > bottom
            ? Math.ceil(((at.y - bottom) / EDGE) * MAX_SCROLL)
            : 0;
      if (by) {
        window.scrollBy(0, by);
        aim();
      }
      frame = requestAnimationFrame(scrollEdges);
    }

    /** The copy under the pointer lands: into the target after a drop,
     *  back to its book after a miss. */
    function settle(dropped: boolean) {
      const copy = ghost;
      ghost = null;
      if (!copy) return;
      const to = dropped ? over?.el : source;
      const box = to
        ?.querySelector(".group-mosaic, .book-cover")
        ?.getBoundingClientRect();
      if (!box || reducedMotion()) return copy.remove();
      const w = copy.offsetWidth;
      const h = copy.offsetHeight;
      // Into the target small, as if put inside; back at full size.
      const scale = dropped ? 0.35 : box.width / w;
      copy
        .animate(
          [
            {
              translate: `${box.left + box.width / 2 - w / 2}px ${box.top + box.height / 2 - h / 2}px`,
              scale: String(scale),
              rotate: "0deg",
              opacity: dropped ? 0 : 0.6,
            },
          ],
          {
            duration: dropped ? 180 : 220,
            easing: "cubic-bezier(0.3, 0, 0.2, 1)",
            fill: "forwards",
          },
        )
        .finished.then(
          () => copy.remove(),
          () => copy.remove(),
        );
    }

    function finish(dropped = false) {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      settle(dropped);
      if (over) delete over.el.dataset.dropOver;
      over = null;
      if (source) delete source.dataset.lifted;
      source = null;
      g = null;
      document.documentElement.classList.remove("book-dragging");
      setDragging(null);
    }

    function feed(e: GestureEvent) {
      if (!g) return;
      const { g: next, effect } = step(g, e);
      g = next;
      const o = latest.current;
      switch (effect) {
        case "lift":
          if (source) source.dataset.lifted = "";
          if (g.touch) timer = window.setTimeout(tick, SELECT_MS);
          break;
        case "drag":
          clearTimeout(timer);
          // A mouse drags straight from the press, with no lift first.
          if (source) source.dataset.lifted = "";
          document.documentElement.classList.add("book-dragging");
          setDragging(tile() === undefined ? "book" : "tile");
          showGhost();
          aim();
          frame = requestAnimationFrame(scrollEdges);
          break;
        case "select": {
          swallowNextClick();
          const path = tile();
          if (path === undefined) o.onSelect(hash());
          else o.onTileMenu(path);
          break;
        }
        case "drop":
          swallowNextClick();
          if (over) drop(over, o);
          break;
      }
      if (g.phase === "done") finish(effect === "drop" && over !== null);
    }

    function drop(spot: NonNullable<typeof over>, o: Options) {
      const { target, after } = spot;
      const path = tile();
      if (path === undefined) {
        if (target.kind === "book" && after !== undefined)
          o.reorder?.(hash(), target.hash, after);
        else {
          const plan = dropPlan(hash(), o.from, target, o.tree);
          if (plan) dropBooks(o.org, plan, o.tree, o.run, o.title);
        }
      } else if (target.kind === "group" && after !== undefined) {
        const siblings = o.from ? o.from.children : o.tree;
        orderTile(o.org, siblings, o.tree, path, target.path, after, o.run);
      } else {
        const plan = tileDrop(path, o.from, target);
        if (plan) dropTile(o.org, plan, o.run);
      }
    }

    const tick = () => feed({ type: "tick", t: performance.now() });

    const onDown = (e: PointerEvent) => {
      if (g || !e.isPrimary || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      const li = (e.target as Element | null)?.closest<HTMLElement>(SOURCES);
      if (!li) return;
      source = li;
      at = { x: e.clientX, y: e.clientY };
      g = press(at.x, at.y, performance.now(), e.pointerType !== "mouse");
      timer = window.setTimeout(tick, HOLD_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (!g || !e.isPrimary) return;
      at = { x: e.clientX, y: e.clientY };
      feed({ type: "move", x: at.x, y: at.y });
      if (g?.phase === "dragging") {
        moveGhost();
        aim();
      }
    };
    const onUp = (e: PointerEvent) => e.isPrimary && feed({ type: "up" });
    const onCancel = (e: PointerEvent) =>
      e.isPrimary && feed({ type: "cancel" });
    // A lifted book holds the touch: the page must not scroll under it.
    // Capture runs before the pull to refresh, which then lets go.
    const onTouchMove = (e: TouchEvent) => {
      if (g && (g.phase === "lifted" || g.phase === "dragging"))
        e.preventDefault();
    };

    const capture = { capture: true };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: false,
    });
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouchMove, capture);
      finish();
    };
  }, [options.enabled]);

  return { dragging };
}
