import { useEffect } from "react";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { rescanFolder } from "./library";

/** Android has no folder watcher, so the library rescans when the app comes
 *  back. A quick switch away and back (the file picker, a notification) does
 *  not need another scan. */
export const RESCAN_GAP_MS = 30_000;

export function rescanDue(now: number, lastAt: number | null): boolean {
  return lastAt === null || now - lastAt >= RESCAN_GAP_MS;
}

/** Rescans every folder each time the app returns to the screen. Launch is
 *  covered already: the backend queues a full scan at start. */
export function useRescanOnResume(): void {
  useEffect(() => {
    if (!isAndroid) return;
    let lastAt: number | null = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!rescanDue(now, lastAt)) return;
      lastAt = now;
      rescanFolder(null).catch((e: unknown) =>
        logFailure("RESUME_RESCAN_FAILED", e),
      );
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
}
