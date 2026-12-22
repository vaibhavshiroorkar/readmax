// What holds this device's uploads, as its last book sync left it. Kept
// apart from bookSync.ts because sync.ts publishes it too, and bookSync.ts
// imports sync.ts.
import { isAndroid } from "../../ui/platform";
import type { UploadHold, UploadNote } from "../devices";

const KEY = "readmax.books.uploadHold";
const NONE = "none";

export function setUploadHold(hold: UploadHold | null) {
  localStorage.setItem(KEY, hold ?? NONE);
}

/** The field for this device's name file; empty before the first book
 *  sync, so a device that never synced books says nothing. */
export function uploadNote(): { uploads?: UploadNote } {
  const kept = localStorage.getItem(KEY);
  if (kept === null) return {};
  const hold = kept === NONE ? null : (kept as UploadHold);
  return { uploads: { hold, background: isAndroid } };
}
