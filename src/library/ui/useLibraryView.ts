// What the library shows: the view, the search, the sort and the grouping,
// and the books that follow from them.
import { useMemo, useState } from "react";
import {
  groupBooks,
  GROUP_BY_LABELS,
  type BookGroup,
  type GroupBy,
  type Grouping,
} from "../grouping";
import {
  booksFor,
  matches,
  SORT_LABELS,
  type SortKey,
  type View,
} from "../query";
import type { LibraryState } from "../useLibrary";
import { categoryLabel } from "../../settings/categories";

const SORT_KEY = "readmax.librarySort.v1";
const GROUP_KEY = "readmax.groupBy";

function loadSort(): SortKey {
  const s = localStorage.getItem(SORT_KEY);
  return s && s in SORT_LABELS ? (s as SortKey) : "title";
}

function loadGroupBy(): GroupBy {
  const g = localStorage.getItem(GROUP_KEY);
  return g && g in GROUP_BY_LABELS ? (g as GroupBy) : "none";
}

/** The grouping a view shows: the Series view always groups by series, All
 *  books uses the saved choice, an opened group keeps its own. */
function groupingFor(view: View, saved: GroupBy): GroupBy {
  if (view.kind === "series") return "series";
  if (view.kind === "group") return view.by;
  return view.kind === "all" ? saved : "none";
}

const TITLES: Record<
  Exclude<View["kind"], "group" | "shelf" | "tag">,
  string
> = {
  all: "Library",
  reading: "Continue reading",
  series: "Series",
  duplicates: "Duplicates",
  missing: "Missing files",
  folders: "Folders and rules",
  catalogs: "Catalogs",
  settings: "Settings",
};

/** `onLeave` runs before every change of view: a selection ends there. */
export function useLibraryView(lib: LibraryState, onLeave: () => void) {
  const [viewState, setViewState] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const [groupBy, setGroupByState] = useState<GroupBy>(loadGroupBy);

  const books = useMemo(() => lib.books ?? [], [lib.books]);
  const by = groupingFor(viewState, groupBy);
  const grouping = useMemo((): Grouping | null => {
    if (by === "none") return null;
    // Groups take the chosen sort; series sort themselves by number.
    return groupBooks(booksFor(books, { kind: "all" }, "", sort), by, {
      shelves: lib.shelves,
      folders: lib.folders,
    });
  }, [books, by, sort, lib.shelves, lib.folders]);
  // An opened group that no longer exists (its last book left the shelf)
  // shows the tiles it came from, instead of an empty page.
  const opened: BookGroup | null =
    viewState.kind === "group"
      ? (grouping?.groups.find((g) => g.key === viewState.key) ?? null)
      : null;
  const view = useMemo(
    (): View =>
      viewState.kind === "group" && !opened
        ? { kind: viewState.from }
        : viewState,
    [viewState, opened],
  );
  const shown = useMemo(
    () =>
      opened
        ? opened.books.filter((b) => matches(b, search))
        : booksFor(books, view, search, sort),
    [opened, books, view, search, sort],
  );
  // Tiles show unless a search is on; a search lists matching books.
  const tiles =
    grouping && !search && (view.kind === "all" || view.kind === "series")
      ? grouping
      : null;
  // The home view opens with the books in progress, then everything.
  const home = view.kind === "all" && !search;
  const reading = useMemo(
    () =>
      home ? booksFor(books, { kind: "reading" }, "", sort).slice(0, 8) : [],
    [home, books, sort],
  );

  const title =
    view.kind === "group"
      ? (opened?.name ?? "")
      : view.kind === "shelf"
        ? (lib.shelves.find((s) => s.id === view.id)?.name ?? "Shelf")
        : view.kind === "tag"
          ? `Tagged ${view.tag}`
          : view.kind === "settings" && view.category
            ? categoryLabel(view.category)
            : TITLES[view.kind];

  function setView(v: View) {
    onLeave();
    setViewState(v);
  }

  function setGroupBy(g: GroupBy) {
    localStorage.setItem(GROUP_KEY, g);
    setGroupByState(g);
  }

  function setSort(s: SortKey) {
    localStorage.setItem(SORT_KEY, s);
    setSortState(s);
  }

  return {
    books,
    /** The view as asked for: an opened group even after it is gone. */
    viewState,
    view,
    setView,
    search,
    setSearch,
    sort,
    setSort,
    groupBy,
    setGroupBy,
    by,
    tiles,
    shown,
    home,
    reading,
    title,
  };
}

export type LibraryView = ReturnType<typeof useLibraryView>;
