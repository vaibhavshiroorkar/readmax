// A book opened from outside Readmax (Open with, a share) stays where the
// other app keeps it. On Android that access ends with the other app's
// grant, so the reader offers to copy it into the library.
import { useState } from "react";
import { keepIncoming, keptText } from "../../library/incoming";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { useSnackFor, type Snackbar } from "../../ui/Snackbar";
import { logFailure } from "../../util/log";

export const ADD_OFFER = "Opened from outside your library.";

/** `offer` is a new number each time the book comes in again, so a second
 *  share of the open book offers again; 0 offers nothing. */
export function useAddOffer(snack: Snackbar, hash: string, offer: number) {
  const [answered, setAnswered] = useState(0);
  const keep = () => {
    setAnswered(offer);
    keepIncoming(hash).then(
      (kept) => {
        snack.show({ text: keptText(kept) });
        if (kept === "copied") bookSyncSoon();
      },
      (e: unknown) =>
        snack.show({
          key: "error",
          text: logFailure("KEEP_INCOMING_FAILED", e),
          tone: "error",
        }),
    );
  };
  useSnackFor(
    snack,
    "add-offer",
    offer !== 0 && offer !== answered
      ? {
          text: ADD_OFFER,
          sticky: true,
          action: { label: "Add to library", run: keep },
          onClose: () => setAnswered(offer),
        }
      : null,
  );
}
