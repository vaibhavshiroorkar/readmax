// A book opened from outside Readmax (Open with, a share) stays where the
// other app keeps it. On Android that access ends with the other app's
// grant, so the reader offers to copy it into the library.
import { useState } from "react";
import { keepIncoming, keptText } from "../../library/incoming";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { useSnackFor, type Snackbar } from "../../ui/Snackbar";
import { logFailure } from "../../util/log";

export const ADD_OFFER = "Opened from outside your library.";

export function useAddOffer(snack: Snackbar, hash: string, offered: boolean) {
  const [answered, setAnswered] = useState(false);
  const keep = () => {
    setAnswered(true);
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
    offered && !answered
      ? {
          text: ADD_OFFER,
          sticky: true,
          action: { label: "Add to library", run: keep },
          onClose: () => setAnswered(true),
        }
      : null,
  );
}
