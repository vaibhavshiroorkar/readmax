// Swipes for foliate's fixed-layout view (PDF, comics, fixed EPUB), which
// only turns on taps and keys. The reflowable paginator has its own swipe;
// this one copies its rule and its slide, so both views feel the same.

/** The side of the screen whose page a swipe brings in. */
export type SwipeTurn = "left" | "right";

/** Movement under this many pixels is a tap, not a swipe. */
const SLOP = 10;
/** foliate's page slide: 300 ms, ease-out quad. */
const SLIDE_MS = 300;
const EASE_OUT_QUAD = "cubic-bezier(0.25, 0.46, 0.45, 0.94)";

/**
 * Whether a swipe turns, by foliate's snap rule: the finger's travel plus its
 * last speed times the page width must pass half the page. `dx` and `vx`
 * (px per ms) are positive when the finger moves right.
 */
export function swipeTurn(
  dx: number,
  vx: number,
  width: number,
): SwipeTurn | null {
  const projected = dx + vx * width;
  if (Math.abs(projected) < width / 2) return null;
  // The finger pulls the next page in from the side it moves away from.
  return projected < 0 ? "right" : "left";
}

export interface FxlSwipeOptions {
  /** Pages follow the finger and slide; read at each swipe. */
  animated: () => boolean;
  /** Shows the page on that side of the screen. */
  turn: (side: SwipeTurn) => Promise<void>;
  onError?: (error: unknown) => void;
}

interface Drag {
  x0: number;
  y0: number;
  x: number;
  t: number;
  vx: number;
  /** Set once the finger has moved past the slop. */
  mode?: "swipe" | "other";
}

/** True when `el` can still scroll sideways the way a finger moving by `dx`
 *  pushes it: a zoomed page pans to its edge before a swipe turns. */
function canPan(el: HTMLElement, dx: number): boolean {
  const room = el.scrollWidth - el.clientWidth;
  if (room <= 1) return false;
  return dx < 0 ? el.scrollLeft < room - 1 : el.scrollLeft > 1;
}

/**
 * Listens for swipes on the fixed-layout renderer `host` and, through
 * `listen`, on each page document inside it. Touches inside a scaled iframe
 * report the same screen coordinates as outside, so screenX is used.
 */
export function fxlSwipe(host: HTMLElement, opts: FxlSwipeOptions) {
  let drag: Drag | null = null;
  let busy = false;
  const targets: EventTarget[] = [];

  const slide = (from: number, to: number, ms: number) => {
    host.style.transform = to ? `translateX(${to}px)` : "";
    return host.animate(
      [
        { transform: `translateX(${from}px)` },
        { transform: `translateX(${to}px)` },
      ],
      { duration: ms, easing: EASE_OUT_QUAD },
    ).finished;
  };

  const onStart = (e: Event) => {
    const { touches, changedTouches } = e as TouchEvent;
    const point = changedTouches[0];
    drag = null;
    if (busy || touches.length > 1 || !point) return;
    drag = {
      x0: point.screenX,
      y0: point.screenY,
      x: point.screenX,
      t: performance.now(),
      vx: 0,
    };
  };

  const onMove = (e: Event) => {
    const { touches, changedTouches } = e as TouchEvent;
    const point = changedTouches[0];
    if (!drag || !point) return;
    if (touches.length > 1 || (globalThis.visualViewport?.scale ?? 1) > 1) {
      if (drag.mode === "swipe") host.style.transform = "";
      drag = null;
      return;
    }
    const dx = point.screenX - drag.x0;
    const dy = point.screenY - drag.y0;
    if (!drag.mode) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
      drag.mode =
        Math.abs(dx) > Math.abs(dy) && !canPan(host, dx) ? "swipe" : "other";
    }
    if (drag.mode !== "swipe") return;
    e.preventDefault();
    const now = performance.now();
    drag.vx = (point.screenX - drag.x) / Math.max(now - drag.t, 1);
    drag.x = point.screenX;
    drag.t = now;
    if (opts.animated()) host.style.transform = `translateX(${dx}px)`;
  };

  const onEnd = () => {
    const done = drag;
    drag = null;
    if (done?.mode !== "swipe") return;
    const dx = done.x - done.x0;
    const width = host.getBoundingClientRect().width;
    const side = swipeTurn(dx, done.vx, width);
    busy = true;
    void finish(side, dx, width).finally(() => (busy = false));
  };

  async function finish(side: SwipeTurn | null, dx: number, width: number) {
    const animated = opts.animated();
    if (!side) {
      if (animated && dx) await slide(dx, 0, SLIDE_MS);
      host.style.transform = "";
      return;
    }
    // The new page comes in from the side named; the old one leaves the other way.
    const out = side === "right" ? -width : width;
    try {
      if (animated) {
        const left = 1 - Math.min(Math.abs(dx) / width, 1);
        await slide(dx, out, Math.max(SLIDE_MS * left, 80));
      }
      await opts.turn(side);
      if (animated) await slide(-out, 0, SLIDE_MS);
    } catch (error) {
      opts.onError?.(error);
    } finally {
      host.style.transform = "";
    }
  }

  // A held page image would lift as a drag ghost, and Android then cancels
  // the touch: the page stops following the finger (seen on the emulator).
  const holdImage = (e: Event) => e.preventDefault();

  const listen = (target: EventTarget) => {
    // Not passive: a sideways drag must stop the browser's own scroll.
    target.addEventListener("touchstart", onStart, { passive: true });
    target.addEventListener("touchmove", onMove, { passive: false });
    target.addEventListener("touchend", onEnd);
    target.addEventListener("touchcancel", onEnd);
    targets.push(target);
  };
  listen(host);

  return {
    /** Adds a page document loaded into the renderer. */
    listen(doc: Document) {
      listen(doc);
      doc.addEventListener("dragstart", holdImage);
    },
    destroy() {
      for (const target of targets) {
        target.removeEventListener("touchstart", onStart);
        target.removeEventListener("touchmove", onMove);
        target.removeEventListener("touchend", onEnd);
        target.removeEventListener("touchcancel", onEnd);
        target.removeEventListener("dragstart", holdImage);
      }
      targets.length = 0;
      host.style.transform = "";
    },
  };
}
