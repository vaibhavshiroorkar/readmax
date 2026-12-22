// Settings > Library problems: what needs the user, worked out from the book
// list and from what Rust recorded (src-tauri/src/library/problems.rs).
// Design: docs/superpowers/specs/2026-12-22-library-problems-design.md.
import { invoke } from "@tauri-apps/api/core";
import { placeAt } from "../reader/engine/locator";
import { getPosition, savePosition, type BookEntry } from "./books";
import { compareBooks } from "./query";

/** A file that was not imported (`path`), or a book that would not open
 *  (`hash`). */
export interface Failure {
  id: number;
  name: string;
  message: string;
  hash: string | null;
  path: string | null;
  folderId: number | null;
}

export interface CopyFile {
  path: string;
  name: string;
  folderId: number;
  size: number;
}

/** A book with two or more files in the library folders. */
export interface ExtraCopies {
  hash: string;
  files: CopyFile[];
}

/** What Rust knows of. */
export interface Recorded {
  failures: Failure[];
  extras: ExtraCopies[];
}

export interface Problems {
  failed: { failure: Failure; book: BookEntry | null }[];
  missing: BookEntry[];
  extras: { book: BookEntry; files: CopyFile[] }[];
  /** Different files with the same title and author. */
  possible: BookEntry[][];
}

export interface KeptOne {
  deleted: number;
  /** The files are not the same after all, so nothing was deleted. */
  differ: boolean;
  failed: string[];
}

export const libraryProblems = () => invoke<Recorded>("library_problems");
export const retryFailedFile = (id: number) =>
  invoke<"added" | "scanning" | "gone">("retry_failed_file", { id });
export const dismissFailure = (id: number) =>
  invoke<void>("dismiss_failure", { id });
/** The reader says how opening a book went; null: it opened. */
export const noteOpen = (hash: string, error: string | null) =>
  invoke<void>("note_open", { hash, error });
/** Asks for a missing book's file and takes only that very book. */
export const locateBook = (hash: string) =>
  invoke<"found" | "different" | "cancelled">("locate_book", { hash });
/** Deletes the book's other files, once each is proven the same. */
export const keepOneCopy = (hash: string, keep: string) =>
  invoke<KeptOne>("keep_one_copy", { hash, keep });

/** What "Keep both" remembers: a pair of books, or one book's own files. */
export const pairKey = (a: string, b: string) => [a, b].sort().join("+");
export const copiesKey = (hash: string) => hash;

export function pairKeys(books: readonly BookEntry[]): string[] {
  return books.flatMap((a, i) =>
    books.slice(i + 1).map((b) => pairKey(a.hash, b.hash)),
  );
}

/** Letters and digits only, so case, punctuation and spaces do not count. */
const plain = (text: string | null) =>
  (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Title and author, or null when either is unknown: the file name alone
 *  never makes two books the same. */
function titleAndAuthor(b: BookEntry): string | null {
  const title = plain(b.customTitle ?? b.title);
  const author = plain(b.author);
  return title && author ? `${title}\n${author}` : null;
}

const otherVolume = (a: BookEntry, b: BookEntry) =>
  a.seriesIndex !== null &&
  b.seriesIndex !== null &&
  a.seriesIndex !== b.seriesIndex;

/** Books that may be the same one twice. Every book in a group matches every
 *  other, and no pair in it was kept by hand. */
export function possibleDuplicates(
  books: readonly BookEntry[],
  kept: ReadonlySet<string>,
): BookEntry[][] {
  const groups = new Map<string, BookEntry[][]>();
  // Oldest first, so a group keeps its order when a book is added.
  const present = books
    .filter((b) => b.copies > 0)
    .sort((a, b) => a.addedAt - b.addedAt || a.hash.localeCompare(b.hash));
  for (const b of present) {
    const key = titleAndAuthor(b);
    if (!key) continue;
    const same = groups.get(key) ?? [];
    const group = same.find((g) =>
      g.every((o) => !otherVolume(o, b) && !kept.has(pairKey(o.hash, b.hash))),
    );
    if (group) group.push(b);
    else same.push([b]);
    groups.set(key, same);
  }
  return [...groups.values()]
    .flat()
    .filter((g) => g.length > 1)
    .sort((a, b) => compareBooks(a[0], b[0], "title"));
}

export function findProblems(
  books: readonly BookEntry[],
  recorded: Recorded,
  kept: ReadonlySet<string>,
): Problems {
  const byHash = new Map(books.map((b) => [b.hash, b]));
  return {
    failed: recorded.failures.flatMap((failure) => {
      const book = failure.hash ? byHash.get(failure.hash) : undefined;
      return failure.hash && !book ? [] : [{ failure, book: book ?? null }];
    }),
    missing: books
      .filter((b) => b.copies === 0)
      .sort((a, b) => compareBooks(a, b, "title")),
    extras: recorded.extras.flatMap(({ hash, files }) => {
      const book = byHash.get(hash);
      return book && !kept.has(copiesKey(hash)) ? [{ book, files }] : [];
    }),
    possible: possibleDuplicates(books, kept),
  };
}

export function countProblems(p: Problems): number {
  return (
    p.failed.length + p.missing.length + p.extras.length + p.possible.length
  );
}

/** What the library says when a book it was given is already there. */
export function alreadyText(titles: readonly string[]): string | null {
  if (titles.length === 0) return null;
  return titles.length === 1
    ? `${titles[0]} is already in your library.`
    : `${titles.length} books are already in your library.`;
}

/** Before `leaving` are removed: gives `kept` the place of the one read last,
 *  as a fraction. Null when `kept` was itself read last. */
export async function takeLatestPlace(
  kept: BookEntry,
  leaving: readonly BookEntry[],
): Promise<number | null> {
  const [own, ...others] = await Promise.all(
    [kept, ...leaving].map((b) => getPosition(b.hash)),
  );
  const latest = others.reduce(
    (best, p) => (p && p.updatedAt > (best?.updatedAt ?? 0) ? p : best),
    own,
  );
  if (!latest || latest === own) return null;
  await savePosition(kept.hash, placeAt(latest.locator.fraction));
  return latest.locator.fraction;
}
