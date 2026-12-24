import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { DragTracker, dragCompletes } from "./gesture";
import { useBackLayer } from "./useBackLayer";
import "./sheet.css";

/** A panel that slides up from the bottom over a dimmed page. A tap on the
 *  page, a drag down on its top edge, Escape or Android's back button closes
 *  it. Colors come from the host through --sheet-* custom properties. */
export function Sheet({
  title,
  onClose,
  tall = false,
  leaving = false,
  waiting = false,
  head,
  className,
  onDragging,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Lists that may be long, like a book's contents. */
  tall?: boolean;
  /** Closed already, and playing its exit (see usePresence). */
  leaving?: boolean;
  /** Content still loading: hidden, its entrance not started, so it slides
   *  up once at its full height instead of growing after it lands. */
  waiting?: boolean;
  /** Shown in place of the title, above the part that scrolls: tabs, or a
   *  search field. */
  head?: ReactNode;
  className?: string;
  /** True when a finger or the mouse starts to pull the sheet, false when it
   *  settles back. Not called when the pull closes it. */
  onDragging?: (dragging: boolean) => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<DragTracker | null>(null);
  const pulled = useRef(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  useBackLayer(!leaving, onClose);
  useEffect(() => {
    if (leaving) return;
    // A field inside with autoFocus took the focus first (child effects run
    // before this one); keep it there, so typing reaches the field.
    // A hidden panel cannot take focus: this runs again once it shows.
    if (!waiting && !panel.current?.contains(document.activeElement))
      panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, leaving, waiting]);

  const grab = (e: PointerEvent<HTMLElement>) => {
    drag.current = new DragTracker(e.clientY, e.timeStamp);
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const next = Math.max(0, drag.current.move(e.clientY, e.timeStamp));
    if (next > 0 && !pulled.current) {
      pulled.current = true;
      onDragging?.(true);
    }
    setOffset(next);
  };
  const release = () => {
    const tracker = drag.current;
    drag.current = null;
    setDragging(false);
    if (!tracker) return;
    const wasPulled = pulled.current;
    pulled.current = false;
    const height = panel.current?.offsetHeight ?? 1;
    if (dragCompletes(offset, height, tracker.velocity)) onClose();
    else {
      setOffset(0);
      if (wasPulled) onDragging?.(false);
    }
  };

  return (
    <div
      className={["sheet-layer", leaving && "leaving", waiting && "waiting"]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="sheet-scrim" onClick={onClose} />
      <section
        ref={panel}
        className={[
          "sheet",
          tall && "sheet-tall",
          dragging && "dragging",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        style={
          offset ? ({ "--drag": `${offset}px` } as CSSProperties) : undefined
        }
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div
          className="sheet-handle"
          onPointerDown={grab}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <div className="sheet-grabber" aria-hidden="true" />
          {!head && <h2 className="sheet-title">{title}</h2>}
        </div>
        {head && <div className="sheet-head">{head}</div>}
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}
