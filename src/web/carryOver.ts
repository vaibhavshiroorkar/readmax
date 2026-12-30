// Before it had a library, the web version kept the last five books opened:
// their bytes in IndexedDB (bookStore.ts), the rest in localStorage. This
// moves them into the library, once.
import type { BookEntry, Position } from "../library/books";
import { displayTitle } from "../library/query";
import type { Mark } from "../reader/marks/marks";
import { logFailure } from "../util/log";

const RECENT_KEY = "readmax.web.recent";
const placeKey = (hash: string) => `readmax.web.position.${hash}`;
const marksKey = (hash: string) => `readmax.web.marks.${hash}`;

export type Ask = <T>(
  command: string,
  args?: Record<string, unknown>,
) => Promise<T>;

export interface OldBooks {
  kv: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  bytes(hash: string): Promise<ArrayBuffer | undefined>;
  drop(hash: string): Promise<void>;
}

/** What the worker needs to add one of them (service.ts, `move_in`). */
export interface OldBook {
  file: File;
  entry: BookEntry;
  position: Position | null;
  marks: Mark[];
}

/** Moves the books in. One leaves the old place only once it is in the
 *  library, so a stop halfway loses nothing. Answers what went wrong. */
export async function moveIn(ask: Ask, old: OldBooks): Promise<string | null> {
  const read = <T>(key: string, none: T): T => {
    const text = old.kv.getItem(key);
    return text ? (JSON.parse(text) as T) : none;
  };
  const failed: string[] = [];
  for (const entry of read<BookEntry[]>(RECENT_KEY, [])) {
    const { hash } = entry;
    try {
      const bytes = await old.bytes(hash);
      if (bytes) {
        const book: OldBook = {
          file: new File([bytes], entry.fileName, {
            lastModified: entry.addedAt,
          }),
          entry,
          position: read(placeKey(hash), null),
          marks: read(marksKey(hash), []),
        };
        await ask("move_in", { book });
        await old.drop(hash);
      }
      old.kv.removeItem(placeKey(hash));
      old.kv.removeItem(marksKey(hash));
      const left = read<BookEntry[]>(RECENT_KEY, []).filter(
        (b) => b.hash !== hash,
      );
      if (left.length) old.kv.setItem(RECENT_KEY, JSON.stringify(left));
      else old.kv.removeItem(RECENT_KEY);
    } catch (e) {
      failed.push(`${displayTitle(entry)}: ${logFailure("MOVE_IN_FAILED", e)}`);
    }
  }
  if (!failed.length) return null;
  return `Not in your library yet: ${failed.join(" ")} Readmax tries again the next time it opens.`;
}
