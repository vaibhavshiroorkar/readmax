// When sync runs on its own, so nobody has to press Sync now.
//
// Pulls: a full sync at launch, when the network comes back, and every
// 5 minutes as a fallback. Between those, a check (one Drive list, watch.ts)
// every 20 s while the app is in front, once a minute while a PC window
// stays open behind others, and at once on return or focus. A check runs
// the full sync only when another device wrote. Nothing runs while hidden.
//
// Pushes: sync.ts sends page turns 10 s after the last, places and settings
// after 3 s, and anything pending as the app hides; bookSync.ts sends added
// or deleted books after 3 s.
//
// Drive cost per device in front: 3 checks a minute at 100 quota units, so
// 300 units a minute, plus about 700 per full sync. Google's free Standard
// tier allows 325,000 units a minute per user (Drive API quotas page).
import { useEffect, useState } from "react";
import { onScanned } from "../library/library";
import { autoSyncNow } from "./autoSync";
import { bookSyncSoon } from "./books/bookSync";
import { flushSync, onSyncStatus, syncStatus, type SyncStatus } from "./sync";

/** The full sync's fallback, for changes no check sees (a book copy
 *  deleted in Drive's web page). */
export const OPEN_SYNC_MS = 5 * 60_000;
/** Checks while the app is in front. */
export const CHECK_MS = 20_000;
/** Checks while a window is visible but not in front. */
export const IDLE_CHECK_MS = 60_000;
/** A return or focus this soon after a check checks nothing new. */
export const RETURN_GAP_MS = 10_000;
const TICK_MS = 5_000;

export function useSyncTriggers(): void {
  useEffect(() => {
    let lastFull = 0;
    let lastCheck = 0;
    const round = (force: boolean) => {
      const now = Date.now();
      lastCheck = now;
      if (force) lastFull = now;
      void autoSyncNow(force);
    };
    const checkIfDue = (gap: number) => {
      if (Date.now() - lastCheck >= gap) round(false);
    };
    round(true);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") return flushSync();
      checkIfDue(RETURN_GAP_MS);
    };
    const onFocus = () => checkIfDue(RETURN_GAP_MS);
    const onOnline = () => round(true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFull >= OPEN_SYNC_MS) return round(true);
      checkIfDue(document.hasFocus() ? CHECK_MS : IDLE_CHECK_MS);
    }, TICK_MS);
    // New books (a folder scan, a download, Open a file) go up soon after.
    const unlisten = onScanned((r) => {
      if (r.report && r.report.added > 0) bookSyncSoon();
    });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      void unlisten.then((off) => off());
    };
  }, []);
}

export function useSyncStatus(): SyncStatus {
  const [status, setStatus] = useState(syncStatus);
  useEffect(() => onSyncStatus(setStatus), []);
  return status;
}
