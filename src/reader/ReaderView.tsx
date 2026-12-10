import { useEffect, useLayoutEffect, useRef } from "react";
import {
  createFoliateView,
  type FoliateView,
  type RelocateDetail,
  type RelocateEvent,
} from "./foliate";
import "./ReaderView.css";

interface ReaderViewProps {
  book: Blob;
  onReady?: (view: FoliateView) => void;
  onRelocate?: (detail: RelocateDetail) => void;
  onError?: (error: unknown) => void;
}

/** Renders one book with foliate-js, paginated, without page-turn animation. */
export function ReaderView({
  book,
  onReady,
  onRelocate,
  onError,
}: ReaderViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Callbacks live in a ref so a new callback identity does not reopen the book.
  const callbacks = useRef({ onReady, onRelocate, onError });
  useLayoutEffect(() => {
    callbacks.current = { onReady, onRelocate, onError };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const view = createFoliateView();
    const handleRelocate = (event: Event) =>
      callbacks.current.onRelocate?.((event as RelocateEvent).detail);
    view.addEventListener("relocate", handleRelocate);
    container.append(view);

    (async () => {
      try {
        await view.open(book);
        if (cancelled) return;
        await view.init({ showTextStart: false });
        if (!cancelled) callbacks.current.onReady?.(view);
      } catch (error) {
        if (!cancelled) callbacks.current.onError?.(error);
      }
    })();

    return () => {
      cancelled = true;
      view.removeEventListener("relocate", handleRelocate);
      view.close();
      view.remove();
    };
  }, [book]);

  return <div className="reader-view" ref={containerRef} />;
}
