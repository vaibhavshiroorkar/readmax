// What the library screen shows: which books, in what order, grouped how.
// Pure functions over the full book list, which the page holds in memory.
import type { SettingsCategory } from "../settings/categories";
import type { InternetPart } from "../internet/part";
import type { BookEntry } from "./books";

export type View =
  | { kind: "all" }
  /** `place`: the group was opened inside that place, so up and the path
   *  lead back to it. */
  | { kind: "group"; path: string; place?: string }
  /** One of the user's places: a sub-library (places.ts). */
  | { kind: "place"; id: string }
  | { kind: "files" }
  | { kind: "duplicates" }
  | { kind: "missing" }
  /** `part`: open that part, not the one open last. */
  | { kind: "internet"; part?: InternetPart }
  | { kind: "settings"; category?: SettingsCategory };

/** Views that show a page of their own rather than books: no search box,
 *  no pull to refresh. */
export function isPageView(view: View): boolean {
  return view.kind === "settings" || view.kind === "internet";
}

export type SortKey =
  "manual" | "title" | "author" | "added" | "opened" | "progress";

export const DEFAULT_SORT: SortKey = "manual";

export const SORT_LABELS: Record<SortKey, string> = {
  manual: "Manual",
  title: "Title",
  author: "Author",
  added: "Recently added",
  opened: "Recently read",
  progress: "Progress",
};

/** The title to show: the user's own name for the book, else the book's
 *  title, else its file name without extension. */
export function displayTitle(b: BookEntry): string {
  return b.customTitle ?? b.title ?? b.fileName.replace(/\.[^.]+$/, "");
}

export function inView(b: BookEntry, view: View): boolean {
  switch (view.kind) {
    case "all":
    case "group":
    case "place":
    case "files":
    case "internet":
    case "settings":
      return true;
    case "duplicates":
      return b.copies > 1;
    case "missing":
      return b.copies === 0;
  }
}

/** Every word must appear in the title, author, series, tags or file name.
 *  A renamed book is found by its new title and by its own. */
export function matches(b: BookEntry, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = [
    displayTitle(b),
    b.title,
    b.author,
    b.series,
    b.fileName,
    ...b.tags,
  ]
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
    case "manual":
    case "added":
      return b.addedAt - a.addedAt || byTitle;
    case "opened":
      return b.lastOpened - a.lastOpened || byTitle;
    case "progress":
      return (b.progress ?? -1) - (a.progress ?? -1) || byTitle;
  }
}

export function booksFor(
  books: BookEntry[],
  view: View,
  search: string,
  sort: SortKey,
  manualOrder: string[] = [],
): BookEntry[] {
  const shown = books.filter((b) => inView(b, view) && matches(b, search));
  if (sort !== "manual" || manualOrder.length === 0)
    return shown.sort((a, b) => compareBooks(a, b, sort));
  const rank = new Map(manualOrder.map((hash, index) => [hash, index]));
  return shown.sort(
    (a, b) =>
      (rank.get(a.hash) ?? rank.size) - (rank.get(b.hash) ?? rank.size) ||
      compareBooks(a, b, sort),
  );
}

export function placeBook(
  order: string[],
  hash: string,
  target: string,
  after: boolean,
): string[] {
  const from = order.indexOf(hash);
  if (from === -1 || hash === target) return order;
  const next = order.filter((id) => id !== hash);
  const at = next.indexOf(target);
  if (at === -1) return order;
  const to = at + Number(after);
  if (to === from) return order;
  next.splice(to, 0, hash);
  return next;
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
