// When sync runs on its own: at launch, each time the app comes back (at
// most every 30 s, like the Android rescan), every few minutes while it
// stays on screen (a PC window left open), and as the app hides, so a page
// turn read on the bus is in Drive before the PC opens the book. Book sync
// also runs soon after a scan adds books.
import { useEffect, useState } from "react";
import { onScanned } from "../library/library";
import { rescanDue } from "../library/resumeRescan";
import { bookSyncNow, bookSyncSoon } from "./books/bookSync";
import {
  flushSync,
  onSyncStatus,
  syncNow,
  syncStatus,
  type SyncStatus,
} from "./sync";

/** While the app stays on screen, the other device's changes arrive this
 *  often without a switch away and back. */
export const OPEN_SYNC_MS = 5 * 60_000;

export function useSyncTriggers(): void {
  useEffect(() => {
    let lastAt = Date.now();
    // Places first: they are small and the reader may be waiting on one.
    const run = () => {
      lastAt = Date.now();
      void syncNow().then(bookSyncNow);
    };
    run();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return flushSync();
      if (rescanDue(Date.now(), lastAt)) run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastAt >= OPEN_SYNC_MS
      )
        run();
    }, 60_000);
    // New books (a folder scan, a download, Open a file) go up soon after.
    const unlisten = onScanned((r) => {
      if (r.report && r.report.added > 0) bookSyncSoon();
    });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      void unlisten.then((off) => off());
    };
  }, []);
}

export function useSyncStatus(): SyncStatus {
  const [status, setStatus] = useState(syncStatus);
  useEffect(() => onSyncStatus(setStatus), []);
  return status;
}
