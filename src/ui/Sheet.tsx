import { useEffect, useRef, type ReactNode } from "react";
import { useBackLayer } from "./useBackLayer";
import "./sheet.css";

/** A panel that slides up from the bottom over a dimmed page. A tap on the
 *  page, Escape or Android's back button closes it. Colors come from the
 *  host through --sheet-* custom properties. */
export function Sheet({
  title,
  onClose,
  tall = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Lists that may be long, like a book's contents. */
  tall?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  useBackLayer(true, onClose);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sheet-layer">
      <div className="sheet-scrim" onClick={onClose} />
      <section
        ref={panel}
        className={tall ? "sheet sheet-tall" : "sheet"}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <h2 className="sheet-title">{title}</h2>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}
