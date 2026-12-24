// Taps, keys, swipes and volume keys on the reading screen: what each one
// does to the page, the bars and the open sheet.
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { logFailure } from "../../util/log";
import type { FoliateView } from "../engine/foliate";
import { fxlSwipe, type SwipeTurn } from "../engine/fxlSwipe";
import {
  clientXInWindow,
  isBookmarkKey,
  isFindKey,
  isTapForReader,
  keyAction,
  tapAction,
  tapZone,
} from "../engine/taps";
import type { ReaderSettings } from "../settings/settings";
import { reducedMotion } from "../../ui/presence";
import { useReaderMode } from "../../ui/readerMode";
import type { Panel } from "./ReaderBars";

export function useReaderInput({
  view,
  stageRef,
  settings,
  panel,
  setPanel,
  setChrome,
  leaving,
  onSelection,
  onBookmark,
  onFind,
  onError,
}: {
  view: FoliateView | null;
  stageRef: RefObject<HTMLDivElement | null>;
  settings: ReaderSettings;
  panel: Panel;
  setPanel: (panel: Panel) => void;
  /** Shows or hides the bars. */
  setChrome: (next: boolean | ((shown: boolean) => boolean)) => void;
  leaving: boolean;
  onSelection: (doc: Document) => void;
  onBookmark: () => void;
  onFind: () => void;
  onError: (message: string) => void;
}) {
  // PDF and comic pages: foliate's fixed-layout view has no swipe of its own.
  const swipe = useRef<ReturnType<typeof fxlSwipe> | null>(null);
  useEffect(() => () => swipe.current?.destroy(), []);

  function turn(move: Promise<void>) {
    move.catch((e: unknown) => onError(logFailure("TURN_FAILED", e)));
  }

  function handleTap(clientX: number) {
    if (panel) return setPanel(null);
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !view) return;
    const action = tapAction(
      tapZone(clientX - rect.left, rect.width),
      settings.tapZones,
    );
    if (action === "bars") return setChrome((shown) => !shown);
    setChrome(false);
    if (action === "left") turn(view.goLeft());
    else if (action === "right") turn(view.goRight());
    else turn(view.next());
  }

  /** A swipe on a PDF or comic page, which slides like a text page. */
  function handleSwipe(side: SwipeTurn): Promise<void> {
    if (!view) return Promise.resolve();
    setChrome(false);
    return side === "left" ? view.goLeft() : view.goRight();
  }

  function handleKey(event: KeyboardEvent) {
    if (isBookmarkKey(event)) {
      // The browser would open its own bookmark dialog.
      event.preventDefault();
      if (!panel && !event.repeat) onBookmark();
      return;
    }
    if (isFindKey(event)) {
      // The browser would open its own search, which sees one page only.
      event.preventDefault();
      if (!event.repeat) onFind();
      return;
    }
    if (event.key === "Escape") return setPanel(null);
    if (panel) return;
    const target = event.target as Element | null;
    if (target?.closest?.("button, input, select, textarea")) return;
    const action = keyAction(event);
    if (!action || !view) return;
    event.preventDefault();
    setChrome(false);
    if (action === "left") turn(view.goLeft());
    else if (action === "right") turn(view.goRight());
    else if (action === "next") turn(view.next());
    else turn(view.prev());
  }

  // Volume down reads on, volume up goes back, in the book's own direction.
  useReaderMode(!leaving, settings, (next) => {
    if (!view || panel) return;
    setChrome(false);
    turn(next ? view.next() : view.prev());
  });

  // Listeners inside book iframes are added once per document, so they call
  // through a ref that always holds the current handlers.
  const animated = () => settings.animate && !reducedMotion();
  const handlers = {
    tap: handleTap,
    key: handleKey,
    select: onSelection,
    swipe: handleSwipe,
    animated,
  };
  const actions = useRef(handlers);
  useLayoutEffect(() => {
    actions.current = handlers;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => actions.current.key(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Swipes for a book that just opened. */
  function openInput(opened: FoliateView) {
    swipe.current?.destroy();
    swipe.current = opened.isFixedLayout
      ? fxlSwipe(opened.renderer, {
          animated: () => actions.current.animated(),
          turn: (side) => actions.current.swipe(side),
          onError: (e) => onError(logFailure("TURN_FAILED", e)),
        })
      : null;
  }

  function handleDocLoad(doc: Document) {
    doc.addEventListener("click", (e) => {
      const frame = doc.defaultView?.frameElement;
      if (frame && isTapForReader(e))
        actions.current.tap(clientXInWindow(e, frame));
    });
    doc.addEventListener("keydown", (e) => actions.current.key(e));
    doc.addEventListener("selectionchange", () => actions.current.select(doc));
    swipe.current?.listen(doc);
  }

  return { handleTap, handleDocLoad, openInput };
}
