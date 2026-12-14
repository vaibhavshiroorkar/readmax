// Saves the reader's place on each page turn and hands it to sync: pushed
// 30 s after the last turn, or at once when the book closes.
import { useEffect, useState } from "react";
import { savePosition } from "../../library/books";
import { flushSync, syncSoon } from "../../sync/sync";
import { logFailure } from "../../util/log";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { toLocator } from "../engine/locator";

export function useSavedPlace(hash: string, view: FoliateView | null) {
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => flushSync, []);

  function savePlace(detail: RelocateDetail) {
    const locator = view && toLocator(detail, view.isFixedLayout);
    if (!locator) return;
    savePosition(hash, locator)
      .then(() => {
        setSaveError(null);
        syncSoon();
      })
      .catch((e: unknown) => setSaveError(logFailure("SAVE_FAILED", e)));
  }

  return { saveError, savePlace };
}
