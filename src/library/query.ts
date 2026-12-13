// What the library screen shows: which books, in what order, grouped how.
// Pure functions over the full book list, which the page holds in memory.
import type { SettingsCategory } from "../settings/categories";
import type { BookEntry } from "./books";
import type { GroupBy } from "./grouping";

export type View =
  | { kind: "all" }
  /** One tile of a grouping, opened. Your own groups are keyed by path
   *  ("group:Fiction/Fantasy"), and Back steps up one level before it
   *  returns to All books. */
  | { kind: "group"; by: Exclude<GroupBy, "none">; key: string }
  | { kind: "duplicates" }
  | { kind: "missing" }
  | { kind: "folders" }
  | { kind: "catalogs" }
  | { kind: "settings"; category?: SettingsCategory };

export type SortKey = "title" | "author" | "added" | "opened" | "progress";

/** The book you are reading comes first (the user's choice, 2026-12-13). */
export const DEFAULT_SORT: SortKey = "opened";

export const SORT_LABELS: Record<SortKey, string> = {
  title: "Title",
  author: "Author",
  added: "Recently added",
  opened: "Recently read",
  progress: "Progress",
};

/** The title to show: the book's own, or its file name without extension. */
export function displayTitle(b: BookEntry): string {
  return b.title ?? b.fileName.replace(/\.[^.]+$/, "");
}

export function inView(b: BookEntry, view: View): boolean {
  switch (view.kind) {
    case "all":
    case "group":
    case "folders":
    case "catalogs":
    case "settings":
      return true;
    case "duplicates":
      return b.copies > 1;
    case "missing":
      return b.copies === 0;
  }
}

/** Every word must appear in the title, author, series, tags or file name. */
export function matches(b: BookEntry, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = [displayTitle(b), b.author, b.series, b.fileName, ...b.tags]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}

export const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

/** Leading "The", "A", "An" do not count when sorting by title. */
function titleKey(b: BookEntry): string {
  return displayTitle(b).replace(/^(the|a|an)\s+/i, "");
}

export function compareBooks(a: BookEntry, b: BookEntry, key: SortKey): number {
  const byTitle = collator.compare(titleKey(a), titleKey(b));
  switch (key) {
    case "title":
      return byTitle;
    case "author":
      return collator.compare(a.author ?? "~", b.author ?? "~") || byTitle;
    case "added":
      return b.addedAt - a.addedAt || byTitle;
    case "opened":
      return b.lastOpened - a.lastOpened || byTitle;
    case "progress":
      return (b.progress ?? -1) - (a.progress ?? -1) || byTitle;
  }
}

/** Books in a series: by number, then title for unnumbered ones. */
export function compareInSeries(a: BookEntry, b: BookEntry): number {
  const ia = a.seriesIndex ?? Number.POSITIVE_INFINITY;
  const ib = b.seriesIndex ?? Number.POSITIVE_INFINITY;
  return ia - ib || collator.compare(titleKey(a), titleKey(b));
}

export function booksFor(
  books: BookEntry[],
  view: View,
  search: string,
  sort: SortKey,
): BookEntry[] {
  const shown = books.filter((b) => inView(b, view) && matches(b, search));
  return shown.sort((a, b) => compareBooks(a, b, sort));
}

/** Muted tones for generated covers, picked by hash so a book keeps its own. */
export const COVER_TONES = [
  "#33505c",
  "#4d4a63",
  "#5b4636",
  "#3f5a45",
  "#5e3f48",
  "#2f4858",
  "#56553a",
  "#463f5a",
];

export function coverTone(hash: string): string {
  const n = Number.parseInt(hash.slice(0, 6), 16);
  return COVER_TONES[(Number.isNaN(n) ? 0 : n) % COVER_TONES.length];
}
