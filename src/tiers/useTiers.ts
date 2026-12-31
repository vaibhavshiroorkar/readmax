// The tier lists as the screen holds them. Read again after each change and
// when a sync brings one.
import { useCallback, useEffect, useState } from "react";
import { onSettingsSynced, touches } from "../sync/signals";
import { logFailure } from "../util/log";
import { tierLists } from "./api";
import type { Tiers } from "./tiers";

export function useTiers() {
  const [data, setData] = useState<Tiers | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      tierLists().then(
        (tiers) => {
          setData(tiers);
          setError(null);
        },
        (e: unknown) => setError(logFailure("TIER_LISTS_LOAD_FAILED", e)),
      ),
    [],
  );

  useEffect(() => {
    void reload();
    return onSettingsSynced((keys) => {
      if (touches(keys, "tierList.", "tierBook.")) void reload();
    });
  }, [reload]);

  /** Runs a change and reads the lists again, also when it failed: another
   *  device may have deleted the list meanwhile. */
  const change = useCallback(
    async (run: () => Promise<void>) => {
      try {
        await run();
      } finally {
        await reload();
      }
    },
    [reload],
  );

  return { data, error, change };
}
