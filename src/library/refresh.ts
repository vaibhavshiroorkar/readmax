// Pull to refresh: rescan every folder and wait until each has reported.
// The backend sends one "scanned" event per folder (and one with folder id 0
// for books opened on their own), so the wait counts folders, not events.

export type WaitResult = "done" | "timeout";

/** Resolves once every folder in `ids` has reported, or at `timeoutMs`.
 *  `subscribe` returns its own unsubscribe. */
export function waitForScans(
  ids: readonly number[],
  subscribe: (cb: (folderId: number) => void) => () => void,
  timeoutMs: number,
): Promise<WaitResult> {
  if (ids.length === 0) return Promise.resolve("done");
  return new Promise((resolve) => {
    const left = new Set(ids);
    const finish = (result: WaitResult) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(result);
    };
    const unsubscribe = subscribe((id) => {
      left.delete(id);
      if (left.size === 0) finish("done");
    });
    const timer = setTimeout(() => finish("timeout"), timeoutMs);
  });
}
