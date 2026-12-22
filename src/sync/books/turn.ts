// What book sync protects when this device's direction changed
// (direction.ts, turnedFrom).
import type { LibraryEntry } from "./libraryFile";
import type { DriveBook, LocalBook, LocalDeleted } from "./plan";
import { newestEntries } from "./libraryFile";

/** Hash -> the time of the list entry this device's copy counts as. */
export const ORIGINS_KEY = "readmax.books.origins";
/** Deletes that stay on this device. */
export const HELD_KEY = "readmax.books.heldDeletes";

/** Hash -> time of each delete that stays on this device. */
export type Held = Record<string, number>;

/** The deletes made here while this device only got: all but those its own
 *  list in Drive already told the others about. */
export function heldDeletes(
  deleted: LocalDeleted[],
  sent: LibraryEntry[],
): Held {
  const told = new Map(
    sent.filter((e) => e.deleted).map((e) => [e.hash, e.at]),
  );
  return Object.fromEntries(
    deleted
      .filter((d) => told.get(d.hash) !== d.deletedAt)
      .map((d) => [d.hash, d.deletedAt]),
  );
}

/** Deleting the book again gives it another time, and that one counts. */
export const isHeld = (held: Held, d: LocalDeleted) =>
  held[d.hash] === d.deletedAt;

/** Held books whose copy is in Drive, as a list of their own: perhaps no
 *  other device lists them. Time 0, so any real entry wins. */
export function heldCopies(held: Held, copies: DriveBook[]): LibraryEntry[] {
  return copies
    .filter((c) => !c.trashed && c.hash in held)
    .map((c) => ({ hash: c.hash, at: 0, deleted: false }));
}

/** Times for the books here that others deleted while this device only sent:
 *  just after that delete, so the book stays here and returns there. */
export function keptBooks(
  books: LocalBook[],
  origins: Record<string, number>,
  remote: LibraryEntry[][],
): Record<string, number> {
  const newest = newestEntries(remote);
  const kept = { ...origins };
  for (const b of books) {
    const other = newest.get(b.hash);
    if (other?.deleted && other.at >= (origins[b.hash] ?? b.addedAt))
      kept[b.hash] = other.at + 1;
  }
  return kept;
}
