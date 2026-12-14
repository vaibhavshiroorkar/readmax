// When sync runs on its own: at launch, each time the app comes back (at
// most every 30 s, like the Android rescan), and as the app hides, so a
// page turn read on the bus is in Drive before the PC opens the book.
import { useEffect, useState } from "react";
import { rescanDue } from "../library/resumeRescan";
import {
  flushSync,
  onSyncStatus,
  syncNow,
  syncStatus,
  type SyncStatus,
} from "./sync";

export function useSyncTriggers(): void {
  useEffect(() => {
    let lastAt = Date.now();
    void syncNow();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return flushSync();
      const now = Date.now();
      if (!rescanDue(now, lastAt)) return;
      lastAt = now;
      void syncNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
}

export function useSyncStatus(): SyncStatus {
  const [status, setStatus] = useState(syncStatus);
  useEffect(() => onSyncStatus(setStatus), []);
  return status;
}
