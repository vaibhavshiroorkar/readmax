// Dragging a cover with the mouse or a finger, for the library and the tier
// lists: the pointer events, the copy under the pointer, the mark on the
// target and the scroll near the edges. When a press becomes a drag is
// decided in ../drag.ts; what can be dragged where, and what a drop does, is
// the page's (`DragPage`). Marks and the copy are set on the DOM directly, so
// a pointer move does not render the page again.
import {
  HOLD_MS,
  press,
  SELECT_MS,
  step,
  type Gesture,
  type GestureEvent,
} from "../drag";
import { reducedMotion } from "../../ui/presence";
import { swallowNextClick } from "../../ui/swallowClick";

/** Where a drop would land: on `el`, or with `after` set, beside it. */
export interface Spot {
  el: HTMLElement;
  after?: boolean;
}

export interface DragPage<S extends Spot> {
  /** Selects what can be dragged. */
  sources: string;
  /** The picture to copy under the pointer. */
  cover: (source: HTMLElement) => Element | null;
  /** The copy's width, as a part of that picture's. */
  copyScale: number;
  hit: (source: HTMLElement, x: number, y: number) => S | null;
  /** The page scrolls while the pointer is just inside these two lines. */
  edges: () => { top: number; bottom: number };
  /** Where the copy goes at the end: into the spot, or back when that is
   *  null. Without `scale` it gets the width of the box. */
  landing: (
    source: HTMLElement,
    spot: S | null,
  ) => { box: DOMRect | undefined; scale?: number };
  /** Escape drops nothing and ends the drag. */
  escapeCancels?: boolean;
  /** A drag began, or with null, ended. */
  onDragging: (source: HTMLElement | null) => void;
  /** A finger held it still. */
  onHeld: (source: HTMLElement) => void;
  onDrop: (source: HTMLElement, spot: S) => void;
}

/** Near the top or bottom edge, in px, the page scrolls while dragging. */
const EDGE = 64;
const MAX_SCROLL = 14;

/** Listens for drags until the function it returns is called. */
export function startDragSession<S extends Spot>(
  page: DragPage<S>,
): () => void {
  let g: Gesture | null = null;
  let source: HTMLElement | null = null;
  let timer = 0;
  let frame = 0;
  let ghost: HTMLElement | null = null;
  let over: S | null = null;
  let at = { x: 0, y: 0 };
  /** The drag is over, by Escape or a long hold, but the button or finger is
   *  still down. Letting go is then no click on what is under it. */
  let spent = false;

  function aim() {
    const next = source && page.hit(source, at.x, at.y);
    if (next?.el === over?.el && next?.after === over?.after) return;
    if (over) delete over.el.dataset.dropOver;
    over = next;
    if (over)
      over.el.dataset.dropOver =
        over.after === undefined ? "" : over.after ? "after" : "before";
  }

  function showGhost() {
    const cover = source && page.cover(source);
    if (!cover) return;
    const r = cover.getBoundingClientRect();
    ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.style.width = `${r.width * page.copyScale}px`;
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

  function scrollEdges() {
    const edges = page.edges();
    const top = edges.top + EDGE;
    const bottom = edges.bottom - EDGE;
    // Something that stays at the foot of the screen is a target, not an edge.
    const below = at.y >= edges.bottom && edges.bottom < window.innerHeight;
    const by =
      at.y < top && at.y > top - EDGE
        ? -Math.ceil(((top - at.y) / EDGE) * MAX_SCROLL)
        : at.y > bottom && !below
          ? Math.ceil(((at.y - bottom) / EDGE) * MAX_SCROLL)
          : 0;
    if (by) {
      window.scrollBy(0, by);
      aim();
    }
    frame = requestAnimationFrame(scrollEdges);
  }

  /** The copy under the pointer lands: into the target after a drop, back
   *  to where it came from after a miss. */
  function settle(dropped: boolean) {
    const copy = ghost;
    ghost = null;
    if (!copy || !source) return copy?.remove();
    const { box, scale } = page.landing(source, dropped ? over : null);
    if (!box || reducedMotion()) return copy.remove();
    const w = copy.offsetWidth;
    const h = copy.offsetHeight;
    copy
      .animate(
        [
          {
            translate: `${box.left + box.width / 2 - w / 2}px ${box.top + box.height / 2 - h / 2}px`,
            scale: String(scale ?? box.width / w),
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
    page.onDragging(null);
  }

  function feed(e: GestureEvent) {
    if (!g || !source) return;
    const { g: next, effect } = step(g, e);
    g = next;
    switch (effect) {
      case "lift":
        source.dataset.lifted = "";
        if (g.touch) timer = window.setTimeout(tick, SELECT_MS);
        break;
      case "drag":
        clearTimeout(timer);
        // A mouse drags straight from the press, with no lift first.
        source.dataset.lifted = "";
        document.documentElement.classList.add("book-dragging");
        page.onDragging(source);
        showGhost();
        aim();
        frame = requestAnimationFrame(scrollEdges);
        break;
      case "select":
        swallowNextClick();
        // False when letting go is what selected.
        spent = e.type === "tick";
        page.onHeld(source);
        break;
      case "drop":
        swallowNextClick();
        if (over) page.onDrop(source, over);
        break;
    }
    if (g.phase === "done") finish(effect === "drop" && over !== null);
  }

  const tick = () => feed({ type: "tick", t: performance.now() });

  const onDown = (e: PointerEvent) => {
    if (e.isPrimary) spent = false;
    if (g || !e.isPrimary || e.button !== 0) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    const el = (e.target as Element | null)?.closest<HTMLElement>(page.sources);
    if (!el) return;
    source = el;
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
  const onUp = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    if (spent) swallowNextClick();
    spent = false;
    feed({ type: "up" });
  };
  const onCancel = (e: PointerEvent) => e.isPrimary && feed({ type: "cancel" });
  const held = () => g?.phase === "lifted" || g?.phase === "dragging";
  // A lifted book holds the touch: the page must not scroll under it.
  // Capture runs before the pull to refresh, which then lets go.
  const onTouchMove = (e: TouchEvent) => {
    if (held()) e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!page.escapeCancels || e.key !== "Escape" || !held()) return;
    e.preventDefault();
    e.stopPropagation();
    spent = true;
    feed({ type: "cancel" });
  };

  const capture = { capture: true };
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("keydown", onKey, capture);
  window.addEventListener("touchmove", onTouchMove, {
    capture: true,
    passive: false,
  });
  return () => {
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("keydown", onKey, capture);
    window.removeEventListener("touchmove", onTouchMove, capture);
    finish();
  };
}
