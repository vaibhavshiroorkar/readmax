/** This device's role under the account's current rule. */
export type Direction = "both" | "send" | "receive";

/** This device writes its files to Drive. */
export const sends = (d: Direction = "both") => d !== "receive";
/** The other devices' changes apply here. */
export const receives = (d: Direction = "both") => d !== "send";

/** The direction this device last synced with under `key`, when it now has
 *  another one; null when nothing changed. A change must not delete
 *  anything by itself, so each engine first protects what the old direction
 *  kept apart:
 *  - it only got: what was deleted here meanwhile stayed here, and comes
 *    back from the account;
 *  - it only sent: what others deleted meanwhile is still here, and goes
 *    back to them.
 *  The engine calls `keepDirection` once that is safely stored. */
export function turnedFrom(
  storage: Pick<Storage, "getItem">,
  key: string,
  now: Direction = "both",
): Direction | null {
  const last = storage.getItem(key) as Direction | null;
  return last && last !== now ? last : null;
}

export function keepDirection(
  storage: Pick<Storage, "setItem">,
  key: string,
  now: Direction = "both",
) {
  storage.setItem(key, now);
}

/** Something each device keeps a copy of, a deleted one as a marker. */
interface Synced {
  id: string;
  updatedAt: number;
  deleted: boolean;
}

/** The entries of `kept` that `other` deleted later, just newer than that:
 *  merged in, they undo the deletes (turnedFrom). */
export function revived<T extends Synced>(kept: T[], other: Synced[]): T[] {
  const gone = new Map(
    other.filter((x) => x.deleted).map((x) => [x.id, x.updatedAt]),
  );
  return kept.flatMap((x) => {
    const at = gone.get(x.id);
    return !x.deleted && at !== undefined && at >= x.updatedAt
      ? [{ ...x, updatedAt: at + 1 }]
      : [];
  });
}
