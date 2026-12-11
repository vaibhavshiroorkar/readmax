import { useRef, useState, type PointerEvent } from "react";
import { DragTracker, dragCompletes } from "./gesture";

/** Lets a finger push a drawer back toward the left edge. Taps and vertical
 *  scrolls pass through: the drag starts only after a clear sideways move.
 *  Returns the distance dragged so far and the pointer handlers. */
export function useSwipeClose(enabled: boolean, onClose: () => void) {
  const drag = useRef<{
    tracker: DragTracker;
    x: number;
    y: number;
    active: boolean;
  } | null>(null);
  const [offset, setOffset] = useState(0);

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (!enabled || e.pointerType === "mouse") return;
      // Track leftward motion as positive distance.
      drag.current = {
        tracker: new DragTracker(-e.clientX, e.timeStamp),
        x: e.clientX,
        y: e.clientY,
        active: false,
      };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        const dx = Math.abs(e.clientX - d.x);
        const dy = Math.abs(e.clientY - d.y);
        if (dy > 10 && dy >= dx) drag.current = null;
        if (dx <= 10 || dx < dy) return;
        // Capture only now: capturing on pointerdown would steal the click
        // from the item under the finger.
        d.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      setOffset(Math.max(0, d.tracker.move(-e.clientX, e.timeStamp)));
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      drag.current = null;
      if (!d?.active) return;
      const width = e.currentTarget.offsetWidth;
      if (dragCompletes(offset, width, d.tracker.velocity)) onClose();
      setOffset(0);
    },
  };
  return {
    offset,
    handlers: { ...handlers, onPointerCancel: handlers.onPointerUp },
  };
}
