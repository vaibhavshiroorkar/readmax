// Saves the reader's place on each page turn and hands it to sync: pushed
// 30 s after the last turn, or at once when the book closes.
import { useEffect, useRef, useState } from "react";
import { savePosition } from "../../library/books";
import { flushSync, syncSoon } from "../../sync/sync";
import { logFailure } from "../../util/log";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { toLocator } from "../engine/locator";

/** How long after a move a new layout still belongs to it. The font of a
 *  chapter loaded on a jump came about 0.1 s later on the emulator. */
const SETTLE_MS = 2000;

interface Move {
  cfi: string | null | undefined;
  at: number;
}
const moveTo = ({ cfi }: RelocateDetail): Move => ({ cfi, at: Date.now() });
const isOver = (move: Move) => Date.now() - move.at > SETTLE_MS;

export function useSavedPlace(hash: string, view: FoliateView | null) {
  const [saveError, setSaveError] = useState<string | null>(null);
  const last = useRef<Move | null>(null);
  useEffect(() => flushSync, []);

  /** The reader moved here. */
  function savePlace(detail: RelocateDetail) {
    last.current = moveTo(detail);
    store(detail);
  }

  /** The page was laid out again. Right after a move that is its chapter's
   *  font: the page now starts elsewhere, and the place saved before could
   *  open a page early. Any later one is no move of the reader's. */
  function settlePlace(detail: RelocateDetail) {
    const move = last.current;
    if (!move || isOver(move)) return;
    if (move.cfi === detail.cfi) return;
    move.cfi = detail.cfi;
    store(detail);
  }

  function store(detail: RelocateDetail) {
    const locator = view && toLocator(detail, view.isFixedLayout);
    if (!locator) return;
    savePosition(hash, locator)
      .then(() => {
        setSaveError(null);
        syncSoon();
      })
      .catch((e: unknown) => setSaveError(logFailure("SAVE_FAILED", e)));
  }

  return { saveError, savePlace, settlePlace };
}
