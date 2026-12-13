// What the library shows: the view, the search, the sort and the grouping,
// and the books that follow from them.
import { useMemo, useState } from "react";
import {
  groupBooks,
  groupKey,
  GROUP_BY_LABELS,
  groupTiles,
  keyPath,
  type BookGroup,
  type GroupBy,
  type Grouping,
} from "../grouping";
import {
  booksIn,
  booksUnder,
  findGroup,
  groupTree,
  parentPath,
  type GroupNode,
} from "../groupTree";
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

const TITLES: Record<Exclude<View["kind"], "group" | "tag">, string> = {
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
  // Groups take the chosen sort; series sort themselves by number.
  const sorted = useMemo(
    () => booksFor(books, { kind: "all" }, "", sort),
    [books, sort],
  );
  const tree = useMemo(() => groupTree(lib.shelves), [lib.shelves]);
  const by = groupingFor(viewState, groupBy);
  const grouping = useMemo(
    (): Grouping | null =>
      by === "none"
        ? null
        : groupBooks(sorted, by, {
            shelves: lib.shelves,
            folders: lib.folders,
          }),
    [sorted, by, lib.shelves, lib.folders],
  );
  // One of your own groups, opened: found in the tree, so an empty group
  // (made in the side menu, or emptied by a move) still opens.
  const node: GroupNode | null =
    viewState.kind === "group" && viewState.by === "groups"
      ? findGroup(tree, keyPath(viewState.key))
      : null;
  // Any other tile, opened. One that no longer exists (a rescan changed the
  // metadata) shows the tiles it came from, instead of an empty page.
  const opened: BookGroup | null =
    viewState.kind === "group" && viewState.by !== "groups"
      ? (grouping?.groups.find((g) => g.key === viewState.key) ?? null)
      : null;
  const view = useMemo(
    (): View =>
      viewState.kind === "group" && !node && !opened
        ? { kind: viewState.from }
        : viewState,
    [viewState, node, opened],
  );
  const shown = useMemo(() => {
    // A group lists its own books; a search covers its subgroups too.
    if (node)
      return search
        ? booksUnder(sorted, node).filter((b) => matches(b, search))
        : booksIn(sorted, node);
    if (opened) return opened.books.filter((b) => matches(b, search));
    return booksFor(books, view, search, sort);
  }, [node, opened, sorted, books, view, search, sort]);
  const subgroups = useMemo(
    () => (node && !search ? groupTiles(sorted, node.children) : []),
    [node, search, sorted],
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
      ? (node?.name ?? opened?.name ?? "")
      : view.kind === "tag"
        ? `Tagged ${view.tag}`
        : view.kind === "settings" && view.category
          ? categoryLabel(view.category)
          : TITLES[view.kind];

  function setView(v: View) {
    onLeave();
    setViewState(v);
  }

  /** Opens one of your own groups by path. */
  function openGroup(path: string) {
    setView({ kind: "group", by: "groups", key: groupKey(path), from: "all" });
  }

  /** Back: up one level of your groups, then where the group was opened. */
  function up() {
    if (view.kind !== "group") return;
    const parent = node ? parentPath(node.path) : null;
    if (parent !== null) openGroup(parent);
    else setView({ kind: view.from });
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
    tree,
    node,
    subgroups,
    openGroup,
    up,
    shown,
    home,
    reading,
    title,
  };
}

export type LibraryView = ReturnType<typeof useLibraryView>;
