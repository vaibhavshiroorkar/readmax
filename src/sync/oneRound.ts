// Account > Sync now, with sync off: one round of what was on before, then
// off as it was. It goes by each device's direction, like any other sync.
import {
  bookSyncOnceNow,
  bookSyncStatus,
  setBookSyncOn,
} from "./books/bookSync";
import { setSyncOn, syncOnceNow } from "./sync";

/** Whether books were on when sync was turned off. Unset when that was
 *  before 0.5.15: books then stay out, since nobody knows. */
const BOOKS_KEY = "readmax.sync.booksBeforeOff";

/** Turns all of sync off, and notes what a round is to cover. */
export function turnSyncOff() {
  localStorage.setItem(BOOKS_KEY, bookSyncStatus().on ? "1" : "0");
  setSyncOn(false);
  setBookSyncOn(false);
}

export function roundHasBooks(): boolean {
  return localStorage.getItem(BOOKS_KEY) === "1";
}

/** Never rejects: the two sync statuses hold the progress, the result and
 *  any error. */
export async function syncOneRound(): Promise<void> {
  await syncOnceNow();
  if (roundHasBooks()) await bookSyncOnceNow();
}
