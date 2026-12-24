// Marks in a book: bookmarks now, highlights and notes later (docs/
// superpowers/specs/2026-12-23-bookmarks-and-search-design.md). A mark keeps
// its id on every device. Removed ones stay as markers without their text,
// so that the removal reaches the other devices.
import { collapse, compare, isCFI } from "foliate-js/epubcfi.js";
import type { Locator } from "../engine/locator";

export interface Mark {
  /** Random, the same on every device. */
  id: string;
  /** The book. */
  hash: string;
  kind: "bookmark";
  /** Null once deleted. */
  locator: Locator | null;
  chapter: string | null;
  /** The first words on the page. */
  text: string | null;
  createdAt: number;
  /** Unix ms of the last change: the newest copy wins in sync. */
  updatedAt: number;
  deleted: boolean;
}

export function newBookmark(
  hash: string,
  locator: Locator,
  chapter: string | null,
  text: string | null,
  now: number,
): Mark {
  return {
    id: crypto.randomUUID(),
    hash,
    kind: "bookmark",
    locator,
    chapter,
    text,
    createdAt: now,
    updatedAt: now,
    deleted: false,
  };
}

/** The marker that a removed mark leaves. */
export function removed(mark: Mark, now: number): Mark {
  return {
    ...mark,
    locator: null,
    chapter: null,
    text: null,
    updatedAt: Math.max(now, mark.updatedAt + 1),
    deleted: true,
  };
}

/** `mark` as it was, newer than its removal: Undo. */
export function restored(mark: Mark, gone: Mark, now: number): Mark {
  return { ...mark, updatedAt: Math.max(now, gone.updatedAt + 1) };
}

/** Whether `mark` starts on the page at `here`. `pages` are the page numbers
 *  in view, for a PDF or comic that shows two at once. */
export function isOnPage(
  { locator }: Mark,
  here: Locator,
  pages: readonly number[] = [],
): boolean {
  if (locator?.kind === "page")
    return (
      here.kind === "page" &&
      (locator.index === here.index || pages.includes(locator.index))
    );
  if (locator?.kind !== "cfi" || here.kind !== "cfi") return false;
  if (!isCFI.test(locator.cfi) || !isCFI.test(here.cfi)) return false;
  const spot = collapse(locator.cfi);
  const fromStart = compare(spot, collapse(here.cfi));
  // A mark at the very end belongs to the next page.
  return (
    fromStart === 0 ||
    (fromStart > 0 && compare(spot, collapse(here.cfi, true)) < 0)
  );
}

/** Sorts marks by their place in the book. */
export function bookOrder(a: Mark, b: Mark): number {
  const [x, y] = [a.locator, b.locator];
  if (x?.kind === "page" && y?.kind === "page") return x.index - y.index;
  if (x?.kind === "cfi" && y?.kind === "cfi") return compare(x.cfi, y.cfi);
  return (x?.fraction ?? 0) - (y?.fraction ?? 0);
}

/** Every mark in the lists: the newest copy of each, the first on a tie. */
export function mergeMarks(...lists: Mark[][]): Mark[] {
  const best = new Map<string, Mark>();
  for (const m of lists.flat()) {
    const seen = best.get(m.id);
    if (!seen || m.updatedAt > seen.updatedAt) best.set(m.id, m);
  }
  return [...best.values()];
}

function isLocator(value: unknown): value is Locator {
  const l = value as Locator | null;
  if (!l || typeof l.fraction !== "number") return false;
  return l.kind === "page"
    ? Number.isInteger(l.index) && Number.isInteger(l.total)
    : l.kind === "cfi" && typeof l.cfi === "string" && isCFI.test(l.cfi);
}

const isTextOrNull = (v: unknown) => v === null || typeof v === "string";

function isMark(value: unknown): value is Mark {
  const m = value as Mark | null;
  return (
    !!m &&
    typeof m.id === "string" &&
    typeof m.hash === "string" &&
    m.kind === "bookmark" &&
    isTextOrNull(m.chapter) &&
    isTextOrNull(m.text) &&
    typeof m.createdAt === "number" &&
    typeof m.updatedAt === "number" &&
    typeof m.deleted === "boolean" &&
    (m.deleted ? m.locator === null : isLocator(m.locator))
  );
}

/** The marks in `data`, without kinds a newer Readmax added. */
export function parseMarks(data: unknown): Mark[] {
  return Array.isArray(data) ? data.filter(isMark) : [];
}

/** What the list shows for a mark. */
export function rowText({ locator, chapter, text }: Mark) {
  const page = locator?.kind === "page" ? `Page ${locator.index + 1}` : null;
  return {
    title: chapter ?? page ?? "Bookmark",
    text: text ?? (chapter ? page : null),
    percent: `${Math.round((locator?.fraction ?? 0) * 100)}%`,
  };
}
