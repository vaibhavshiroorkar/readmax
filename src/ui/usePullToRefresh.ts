// Pull down from the top of the page to refresh. Touch only: a mouse has
// no pull, and Windows watches folders anyway.
import { useEffect, useRef, useState } from "react";
import { PULL_TRIGGER, pullOffset, pullReleases } from "./pull";

/** Touches that start here belong to something else: a sheet, the drawer,
 *  or a slider. Rows that scroll sideways need no entry: a sideways start
 *  is never taken as a pull. */
const NOT_A_PULL = ".sheet-layer, .side, .side-scrim, input";

/** The spinner shows at least this long, so a quick refresh still reads as
 *  one. */
const MIN_SPIN_MS = 600;

export interface Pull {
  /** How far the indicator has moved down, in px. */
  offset: number;
  refreshing: boolean;
}

export function usePullToRefresh(
  enabled: boolean,
  onRefresh: () => Promise<unknown>,
): Pull {
  const [pull, setPull] = useState<Pull>({ offset: 0, refreshing: false });
  const latest = useRef(onRefresh);
  useEffect(() => {
    latest.current = onRefresh;
  });

  useEffect(() => {
    if (!enabled) return;
    let start: { x: number; y: number } | null = null;
    let offset = 0;
    let busy = false;
    const atTop = () => (document.scrollingElement?.scrollTop ?? 0) <= 0;

    const onStart = (e: TouchEvent) => {
      const target = e.target as Element | null;
      if (busy || e.touches.length !== 1 || !atTop()) return;
      if (target?.closest?.(NOT_A_PULL)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      offset = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      // Another gesture took the touch (a book lifted to drag): not a pull.
      if (e.defaultPrevented) {
        start = null;
        if (offset) setPull({ offset: 0, refreshing: false });
        return;
      }
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      // A sideways or upward start is a scroll, not a pull.
      if (offset === 0 && (Math.abs(dx) > Math.abs(dy) || dy < 0)) {
        start = null;
        return;
      }
      offset = pullOffset(dy);
      setPull({ offset, refreshing: false });
    };
    const onEnd = () => {
      if (!start) return;
      start = null;
      if (!pullReleases(offset)) {
        setPull({ offset: 0, refreshing: false });
        return;
      }
      busy = true;
      setPull({ offset: PULL_TRIGGER, refreshing: true });
      const minimum = new Promise((r) => setTimeout(r, MIN_SPIN_MS));
      Promise.all([latest.current(), minimum]).finally(() => {
        busy = false;
        setPull({ offset: 0, refreshing: false });
      });
    };

    const options = { passive: true };
    window.addEventListener("touchstart", onStart, options);
    window.addEventListener("touchmove", onMove, options);
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  return pull;
}
