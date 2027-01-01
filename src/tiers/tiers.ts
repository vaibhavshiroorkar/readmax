// Tier lists as the page and sync hold them (Rust: store/tiers.rs).
import type { BookEntry } from "../library/books";
import { displayTitle } from "../library/query";

export interface TierRow {
  /** What a book's `row` names, so a new name moves no book. */
  id: number;
  name: string;
  /** 1 to 8, a place in the palette (tiers.css). */
  colour: number;
}

export interface TierList {
  /** The same on every device; two lists may share a name. */
  id: string;
  name: string;
  rows: TierRow[];
}

export interface TierBook {
  list: string;
  hash: string;
  /** A row's id; null: not ranked. */
  row: number | null;
  /** Orders the books of one row. Whole numbers. */
  spot: number;
  /** As noted when the book was added or moved: shown once it has left the
   *  library. */
  title: string;
  author: string | null;
}

/** Every list by name, every entry in the order its row shows it. */
export interface Tiers {
  lists: TierList[];
  books: TierBook[];
}

/** The longest name of a list (store/tiers.rs, MAX_NAME). */
export const MAX_NAME = 60;
/** The longest name of a row (store/tiers.rs, MAX_ROW_NAME). */
export const MAX_ROW_NAME = 20;

/** One book of a list as the page shows it. */
export interface Shown {
  hash: string;
  title: string;
  author: string | null;
  row: number | null;
  /** Null once the book has left the library. */
  entry: BookEntry | null;
}

export interface Board {
  rows: (TierRow & { books: Shown[] })[];
  unranked: Shown[];
}

/** One list's books in their rows. A row this version does not know, from a
 *  newer Readmax, counts as not ranked here and stays as it is in the data. */
export function boardOf(
  list: TierList,
  books: TierBook[],
  library: BookEntry[],
): Board {
  const here = new Map(library.map((b) => [b.hash, b]));
  const shown = books
    .filter((b) => b.list === list.id)
    .map(({ hash, title, author, row }): Shown => {
      const entry = here.get(hash) ?? null;
      return entry
        ? { hash, title: displayTitle(entry), author: entry.author, row, entry }
        : { hash, title, author, row, entry };
    });
  const known = new Set(list.rows.map((r) => r.id));
  return {
    rows: list.rows.map((r) => ({
      ...r,
      books: shown.filter((b) => b.row === r.id),
    })),
    unranked: [
      ...shown.filter((b) => b.row === null),
      ...shown.filter((b) => b.row !== null && !known.has(b.row)),
    ],
  };
}

/** The book that `hash` must stand in front of to move one place earlier
 *  (-1) or later (1). Null: the end. Undefined: it cannot move that way. */
export function moveTarget(
  row: Pick<Shown, "hash">[],
  hash: string,
  step: -1 | 1,
): string | null | undefined {
  const at = row.findIndex((b) => b.hash === hash);
  const to = at + step;
  if (at < 0 || to < 0 || to >= row.length) return undefined;
  return row[step < 0 ? to : to + 1]?.hash ?? null;
}

export const countBooks = (n: number) => (n === 1 ? "1 book" : `${n} books`);

/** What adding `asked` books did, of which `added` were new to the list. */
export function addedText(added: number, asked: number, name: string): string {
  if (added === 0) return `Already in ${name}.`;
  const there = asked - added;
  const rest = there
    ? ` ${there} ${there === 1 ? "was" : "were"} there already.`
    : "";
  return `Added ${countBooks(added)} to ${name}.${rest}`;
}
