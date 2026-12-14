// Dragging a book onto a book, a group tile or the "Move up a level" bar.
// The rules live in ../drag.ts; this wires them to pointer events. The
// cover copy and the target ring are set on the DOM directly, so a pointer
// move does not render the grid again.
import { useEffect, useRef, useState } from "react";
import {
  bookDrop,
  dropMessage,
  dropPlan,
  HOLD_MS,
  press,
  SELECT_MS,
  step,
  type DropPlan,
  type Gesture,
  type GestureEvent,
  type Target,
} from "../drag";
import { findGroup, type GroupNode } from "../groupTree";
import { changeShelves, createShelf } from "../library";
import { swallowNextClick } from "../../ui/swallowClick";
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
  run: RunChange;
}

export interface BookDrag {
  /** True while a book is being dragged: the up bar shows. */
  dragging: boolean;
  /** The path of a group a drop just made, to be renamed. */
  renaming: string | null;
  stopRenaming: () => void;
}

/** Near the top or bottom edge, in px, the page scrolls while dragging. */
const EDGE = 64;
const MAX_SCROLL = 14;

const DROP_TARGETS = "[data-book], [data-group], [data-drop-up]";

export function useBookDrag(options: Options): BookDrag {
  const [dragging, setDragging] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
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

    function hit(x: number, y: number): typeof over {
      const el = document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>(DROP_TARGETS);
      if (!el) return null;
      if (el.dataset.dropUp !== undefined)
        return { el, target: { kind: "up" } as const };
      if (el.dataset.group)
        return {
          el,
          target: { kind: "group", path: el.dataset.group } as const,
        };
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
      const cover = source?.querySelector(".cover");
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

    function finish() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      ghost?.remove();
      ghost = null;
      if (over) delete over.el.dataset.dropOver;
      over = null;
      if (source) delete source.dataset.lifted;
      source = null;
      g = null;
      document.documentElement.classList.remove("book-dragging");
      setDragging(false);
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
          document.documentElement.classList.add("book-dragging");
          setDragging(true);
          showGhost();
          aim();
          frame = requestAnimationFrame(scrollEdges);
          break;
        case "select":
          swallowNextClick();
          o.onSelect(hash());
          break;
        case "drop": {
          swallowNextClick();
          if (over?.target.kind === "book" && over.after !== undefined)
            o.reorder?.(hash(), over.target.hash, over.after);
          else {
            const plan = over && dropPlan(hash(), o.from, over.target, o.tree);
            if (plan) apply(plan, o, setRenaming);
          }
          break;
        }
      }
      if (g.phase === "done") finish();
    }

    const tick = () => feed({ type: "tick", t: performance.now() });

    const onDown = (e: PointerEvent) => {
      if (g || !e.isPrimary || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      const li = (e.target as Element | null)?.closest<HTMLElement>(
        ".lib-main [data-book]",
      );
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

  return { dragging, renaming, stopRenaming: () => setRenaming(null) };
}

function apply(plan: DropPlan, o: Options, onFresh: (path: string) => void) {
  let made: string | null = null;
  /** A group implied by its subgroups gets its own row, as in the picker. */
  const idOf = async (path: string) => {
    const known = plan.fresh ? null : findGroup(o.tree, path)?.shelf;
    if (known) return known.id;
    const shelf = await createShelf(path);
    made = shelf.name;
    return shelf.id;
  };
  o.run(
    async () => {
      const to = plan.to === null ? null : await idOf(plan.to);
      await changeShelves(plan.hashes, to, plan.from?.shelf?.id ?? null);
    },
    dropMessage(plan, o.title),
    () => {
      if (plan.fresh && made) onFresh(made);
    },
  );
}
