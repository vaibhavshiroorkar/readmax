// Which way sync runs on this device: both ways (default), send only or
// receive only. Kept on this device, never synced: it says how this device
// takes part, as the Sync switch does.
export type Direction = "both" | "send" | "receive";

export const DIRECTION_KEY = "readmax.sync.direction";

export function readDirection(storage: Pick<Storage, "getItem">): Direction {
  const v = storage.getItem(DIRECTION_KEY);
  return v === "send" || v === "receive" ? v : "both";
}

export function writeDirection(
  storage: Pick<Storage, "setItem" | "removeItem">,
  d: Direction,
) {
  if (d === "both") storage.removeItem(DIRECTION_KEY);
  else storage.setItem(DIRECTION_KEY, d);
}

/** This device writes its files to Drive. */
export const sends = (d: Direction = "both") => d !== "receive";
/** The other devices' changes apply here. */
export const receives = (d: Direction = "both") => d !== "send";
