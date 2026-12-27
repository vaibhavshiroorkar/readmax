import { warn } from "@tauri-apps/plugin-log";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  createFoliateView,
  type FoliateView,
  type LoadEvent,
  type RelocateDetail,
  type RelocateReason,
} from "../engine/foliate";
import { joinLines } from "../engine/brokenLines";
import type { InitTarget } from "../engine/locator";
import { coverPage } from "../engine/opening";
import "./ReaderView.css";

export interface ReaderViewProps {
  book: Blob;
  /**
   * Where to start: a CFI, section index or fraction, null for the start of
   * the text, or undefined for the first page (the benchmark uses this).
   */
  initialLocation?: InitTarget | null;
  /** After the book is parsed and before the first page shows. */
  onOpen?: (view: FoliateView) => void;
  /** After the first page shows. */
  onReady?: (view: FoliateView) => void;
  onRelocate?: (detail: RelocateDetail, reason: RelocateReason) => void;
  /** Each time a book document loads into an iframe. */
  onLoad?: (doc: Document, index: number) => void;
  onError?: (error: unknown) => void;
}

/** Renders one book with foliate-js. */
export function ReaderView({
  book,
  initialLocation,
  ...handlers
}: ReaderViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Callbacks live in a ref so a new callback identity does not reopen the book.
  const callbacks = useRef(handlers);
  // Read once per book: a later change of start point must not reopen it.
  const start = useRef(initialLocation);
  useLayoutEffect(() => {
    callbacks.current = handlers;
    start.current = initialLocation;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const view = createFoliateView();
    const handleLoad = (event: Event) => {
      const { doc, index } = (event as LoadEvent).detail;
      // Before foliate lays the chapter out, so that happens once.
      if (!view.isFixedLayout) joinLines(doc);
      callbacks.current.onLoad?.(doc, index);
    };
    // The renderer's event carries the reason; by the time it reaches this
    // listener, foliate has already updated view.lastLocation.
    const handleRelocate = (event: Event) => {
      const reason = (event as CustomEvent<{ reason: RelocateReason }>).detail
        .reason;
      if (view.lastLocation)
        callbacks.current.onRelocate?.(view.lastLocation, reason);
    };
    view.addEventListener("load", handleLoad);
    container.append(view);

    (async () => {
      try {
        await view.open(book);
        if (cancelled) return;
        view.renderer.addEventListener("relocate", handleRelocate);
        callbacks.current.onOpen?.(view);
        await initAt(view, start.current);
        if (!cancelled) callbacks.current.onReady?.(view);
      } catch (error) {
        if (!cancelled) callbacks.current.onError?.(error);
      }
    })();

    return () => {
      cancelled = true;
      view.removeEventListener("load", handleLoad);
      view.renderer?.removeEventListener("relocate", handleRelocate);
      view.close();
      view.remove();
    };
  }, [book]);

  return <div className="reader-view" ref={containerRef} />;
}

async function initAt(
  view: FoliateView,
  location: InitTarget | null | undefined,
): Promise<void> {
  if (location === undefined) return view.init({ showTextStart: false });
  if (location === null) {
    // A new book: its cover page, else the start of its text.
    const cover = coverPage(view.book);
    if (cover) return view.init({ lastLocation: cover });
    if (view.isFixedLayout) {
      await view.goTo(0);
      return;
    }
    return view.init({ showTextStart: true });
  }
  try {
    if (typeof location === "number") await view.goTo(location);
    else await view.init({ lastLocation: location });
  } catch (error) {
    void warn(
      `Saved position ${JSON.stringify(location)} did not resolve, opening at the start: ${String(error)}`,
    );
    await view.init({ showTextStart: true });
  }
}
