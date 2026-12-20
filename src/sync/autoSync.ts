// watch.ts's automatic round, wired to the app: Google's token, the real
// Drive, and the two syncs (progress and settings first, then books).
import { accessToken } from "../account/google";
import { bookSyncNow, bookSyncStatus } from "./books/bookSync";
import { listAll } from "./drive";
import { deviceId, syncNow, syncStatus } from "./sync";
import { autoSync } from "./watch";

let running: Promise<void> | null = null;
let retries = 0;

/** One automatic round; a round asked for during another is dropped, since
 *  that one already reads Drive. Never rejects. */
export function autoSyncNow(force: boolean): Promise<void> {
  if (running) return running;
  running = autoSync(
    {
      token: accessToken,
      listAll,
      device: deviceId(),
      storage: localStorage,
      enabled: () => syncStatus().on || bookSyncStatus().on,
      // Places first: they are small and the reader may be waiting on one.
      sync: () => syncNow().then(bookSyncNow),
      failed: () => {
        const books = bookSyncStatus();
        if (syncStatus().error || books.error) return true;
        // Older senders publish before uploading. Retry briefly, then let the
        // five minute fallback handle a sender waiting for Wi-Fi.
        if (books.on && books.waitingForUpload && retries < 3) {
          retries++;
          return true;
        }
        retries = 0;
        return false;
      },
    },
    force,
  ).finally(() => {
    running = null;
  });
  return running;
}
