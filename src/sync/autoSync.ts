// watch.ts's automatic round, wired to the app: Google's token, the real
// Drive, and the two syncs (progress and settings first, then books).
import { accessToken } from "../account/google";
import { bookSyncNow, bookSyncStatus } from "./books/bookSync";
import { listAll } from "./drive";
import { deviceId, syncNow, syncStatus } from "./sync";
import { autoSync } from "./watch";

let running: Promise<void> | null = null;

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
      failed: () => !!(syncStatus().error || bookSyncStatus().error),
    },
    force,
  ).finally(() => {
    running = null;
  });
  return running;
}
