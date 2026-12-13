// Holding something still for half a second (a touch), or right-clicking it
// (a mouse), opens its options. Android fires no contextmenu on a long-press
// over plain text, so a touch keeps its own timer.
import { useRef, type MouseEvent, type PointerEvent } from "react";
import { HOLD_MS, SLOP_PX } from "../drag";
import { swallowNextClick } from "../../ui/swallowClick";

interface Press {
  x: number;
  y: number;
  timer: number;
  /** The options opened: the contextmenu Android may still send is spent. */
  held: boolean;
}

/** One press at a time, so one ref serves every row: `{...hold(() => ...)}`. */
export function useHold() {
  const press = useRef<Press | null>(null);
  const clear = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  return (onHold: () => void) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      clear();
      const p: Press = { x: e.clientX, y: e.clientY, timer: 0, held: false };
      p.timer = window.setTimeout(() => {
        p.held = true;
        swallowNextClick();
        onHold();
      }, HOLD_MS);
      press.current = p;
    },
    onPointerMove: (e: PointerEvent) => {
      const p = press.current;
      if (
        p &&
        !p.held &&
        Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP_PX
      )
        clear();
    },
    onPointerUp: () => {
      if (!press.current?.held) clear();
    },
    onPointerCancel: clear,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      const touch = press.current;
      if (touch) {
        if (touch.held) return;
        clear();
        swallowNextClick();
      }
      onHold();
    },
  });
}
