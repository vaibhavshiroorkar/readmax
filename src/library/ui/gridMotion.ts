// Books and group tiles glide to their new places when the grid's order
// changes (a drop, a sort, a delete), and new ones fade in. FLIP: positions
// are kept from the last change, relative to the grid so scrolling does not
// count, and each item starts the animation from where it was.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { reducedMotion } from "../../ui/presence";

export type Spots = Map<string, { x: number; y: number }>;

export interface Motion {
  moved: { key: string; dx: number; dy: number }[];
  entered: string[];
}

/** Under a pixel is rounding, not a move. */
const STILL = 1;

/** What changed between two layouts. */
export function motion(before: Spots, after: Spots): Motion {
  const out: Motion = { moved: [], entered: [] };
  for (const [key, to] of after) {
    const from = before.get(key);
    if (!from) {
      out.entered.push(key);
      continue;
    }
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    if (Math.abs(dx) >= STILL || Math.abs(dy) >= STILL)
      out.moved.push({ key, dx, dy });
  }
  return out;
}

const keyOf = (el: HTMLElement) => el.dataset.book ?? el.dataset.tile;

function measure(grid: HTMLElement): Spots {
  const base = grid.getBoundingClientRect();
  const spots: Spots = new Map();
  for (const el of grid.children) {
    if (!(el instanceof HTMLElement)) continue;
    const key = keyOf(el);
    if (key === undefined) continue;
    const r = el.getBoundingClientRect();
    spots.set(key, { x: r.left - base.left, y: r.top - base.top });
  }
  return spots;
}

/** Only what is on screen, before or after, is worth animating. */
function onScreen(el: HTMLElement, dy: number): boolean {
  const r = el.getBoundingClientRect();
  const h = window.innerHeight;
  return (r.bottom > 0 && r.top < h) || (r.bottom + dy > 0 && r.top + dy < h);
}

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Animates `grid`'s items whenever their order or number changes. */
export function useGridMotion(grid: RefObject<HTMLElement | null>) {
  const spots = useRef<Spots | null>(null);
  const order = useRef("");

  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const keys = [...el.children]
      .map((c) => (c instanceof HTMLElement ? keyOf(c) : undefined))
      .join("|");
    if (keys === order.current) return;
    order.current = keys;
    const after = measure(el);
    const before = spots.current;
    spots.current = after;
    // The first layout, and a new grid (another group opened), arrive
    // with their own motion (groups.css).
    if (!before || reducedMotion()) return;
    const { moved, entered } = motion(before, after);
    if (!moved.length && !entered.length) return;
    const byKey = new Map(
      [...el.children]
        .filter((c): c is HTMLElement => c instanceof HTMLElement)
        .map((c) => [keyOf(c), c]),
    );
    for (const m of moved) {
      const item = byKey.get(m.key);
      if (!item || !onScreen(item, m.dy)) continue;
      item.animate(
        [{ translate: `${m.dx}px ${m.dy}px` }, { translate: "0 0" }],
        { duration: 280, easing: EASE },
      );
    }
    // A grid opened fresh has every item new: groups.css slides it in.
    if (entered.length === after.size) return;
    for (const key of entered) {
      const item = byKey.get(key);
      if (!item || !onScreen(item, 0)) continue;
      item.animate(
        [
          { opacity: 0, scale: "0.92" },
          { opacity: 1, scale: "1" },
        ],
        { duration: 240, easing: EASE, delay: 60 },
      );
    }
  });

  // A resize reflows the grid without a change of order: positions taken
  // before it would send items flying from the wrong places.
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const watch = new ResizeObserver(() => {
      spots.current = measure(el);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [grid]);
}
