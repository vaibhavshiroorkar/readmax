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
