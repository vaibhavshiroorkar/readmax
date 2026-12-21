import { useEffect, useMemo, useState } from "react";
import { bookSections, SECTION_LABELS, type SectionBy } from "../grouping";
import {
  booksIn,
  booksUnder,
  findGroup,
  groupTiles,
  groupTree,
  parentPath,
  ungrouped,
  type GroupNode,
} from "../groupTree";
import {
  booksFor,
  DEFAULT_SORT,
  placeBook,
  SORT_LABELS,
  type SortKey,
  type View,
} from "../query";
import type { LibraryState } from "../useLibrary";
import { livePlaces, placeBooks, placeGroups, type Place } from "../places";
import { usePlaces } from "../placesStore";
import { categoryLabel } from "../../settings/categories";
import { onSettingsSynced, settingsChanged, touches } from "../../sync/signals";

export const SORT_KEY = "readmax.librarySort.v2";
export const SECTION_KEY = "readmax.sectionBy";
const LEGACY_GROUP_KEY = "readmax.groupBy";
export const ORDER_KEY = "readmax.libraryOrder";
/** "off" hides the percent read on covers; anything else shows it. */
export const PROGRESS_KEY = "readmax.showProgress";

const loadShowProgress = () => localStorage.getItem(PROGRESS_KEY) !== "off";

function loadSort(): SortKey {
  const saved = localStorage.getItem(SORT_KEY);
  return saved && Object.prototype.hasOwnProperty.call(SORT_LABELS, saved)
    ? (saved as SortKey)
    : DEFAULT_SORT;
}

function loadSection(): SectionBy {
  const saved =
    localStorage.getItem(SECTION_KEY) ?? localStorage.getItem(LEGACY_GROUP_KEY);
  // User group choices now live in tabs. Metadata choices work as sections.
  return saved && Object.prototype.hasOwnProperty.call(SECTION_LABELS, saved)
    ? (saved as SectionBy)
    : "none";
}

function loadOrder(): Record<string, string[]> {
  try {
    const orders: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) ?? "{}");
    if (!orders || typeof orders !== "object" || Array.isArray(orders))
      return {};
    return Object.fromEntries(
      Object.entries(orders).filter(
        ([, order]) =>
          Array.isArray(order) &&
          order.every((hash) => typeof hash === "string"),
      ),
    );
  } catch {
    return {};
  }
}

/** The key of a group's hand-set book order in ORDER_KEY. */
function groupScope(node: GroupNode): string {
  return node.shelf
    ? `group-id:${node.shelf.id}`
    : `group-path:${node.path.toLowerCase()}`;
}

const TITLES: Record<View["kind"], string> = {
  all: "Library",
  group: "Library",
  place: "Library",
  files: "My files",
  duplicates: "Duplicates",
  missing: "Missing files",
  catalogs: "Catalog",
  internet: "Internet",
  settings: "Settings",
};

export function useLibraryView(lib: LibraryState, onLeave: () => void) {
  const [viewState, setViewState] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const [sectionBy, setSectionState] = useState<SectionBy>(loadSection);
  const [orders, setOrders] = useState(loadOrder);
  const [showProgress, setShowProgressState] = useState(loadShowProgress);
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (!touches(keys, "library.")) return;
        setSortState(loadSort());
        setSectionState(loadSection());
        setOrders(loadOrder());
        setShowProgressState(loadShowProgress());
      }),
    [],
  );

  const books = useMemo(() => lib.books ?? [], [lib.books]);
  const tree = useMemo(() => groupTree(lib.shelves), [lib.shelves]);
  const allPlaces = usePlaces();
  const places = useMemo(() => livePlaces(allPlaces), [allPlaces]);
  const node =
    viewState.kind === "group" ? findGroup(tree, viewState.path) : null;
  const placeId =
    viewState.kind === "place"
      ? viewState.id
      : viewState.kind === "group"
        ? viewState.place
        : undefined;
  const place: Place | null = places.find((p) => p.id === placeId) ?? null;
  const view = useMemo<View>(
    () =>
      (viewState.kind === "group" && !node) ||
      (viewState.kind === "place" && !place)
        ? { kind: "all" }
        : viewState,
    [node, place, viewState],
  );
  const inPlace = view.kind === "place" ? place : null;
  const scope = node
    ? groupScope(node)
    : inPlace
      ? `place:${inPlace.id}`
      : view.kind;
  const manualOrder = orders[scope];
  const shown = useMemo(() => {
    // Grouped books live in their groups' tiles, not at the top level.
    const members = inPlace
      ? placeBooks(inPlace, tree, books, search !== "")
      : !node
        ? search || view.kind !== "all"
          ? books
          : ungrouped(books)
        : search
          ? booksUnder(books, node)
          : booksIn(books, node);
    const filter: View = inPlace ? { kind: "all" } : view;
    return booksFor(members, filter, search, sort, manualOrder);
  }, [inPlace, tree, node, books, view, search, sort, manualOrder]);
  const tiles = useMemo(() => {
    if (search || (view.kind !== "all" && !node && !inPlace)) return [];
    const sorted = booksFor(books, { kind: "all" }, "", sort);
    const level = inPlace
      ? placeGroups(inPlace, tree)
      : node
        ? node.children
        : tree;
    // A tile previews its books in the order its opened group shows them.
    return groupTiles(level, sorted, 4, (n, own) =>
      booksFor(own, { kind: "all" }, "", sort, orders[groupScope(n)]),
    );
  }, [search, view.kind, node, inPlace, books, tree, sort, orders]);
  const sections = useMemo(
    () =>
      sectionBy === "none"
        ? null
        : bookSections(shown, sectionBy, lib.folders, tiles),
    [sectionBy, shown, lib.folders, tiles],
  );
  // With sections, a tile sits in its books' sections; an empty group has
  // none, so it shows above them.
  const looseTiles = useMemo(
    () => (sections ? tiles.filter((t) => t.count === 0) : []),
    [sections, tiles],
  );
  const visible = useMemo(
    () => [
      ...new Set(
        (sections?.flatMap((section) => section.books) ?? shown).map(
          (book) => book.hash,
        ),
      ),
    ],
    [sections, shown],
  );
  const title = inPlace
    ? inPlace.name
    : view.kind === "settings" && view.category
      ? categoryLabel(view.category)
      : TITLES[view.kind];

  function setView(next: View) {
    onLeave();
    setSearch("");
    setViewState(next);
  }

  /** Inside a place, the group stays in it: up leads back there. */
  function openGroup(path: string) {
    setView(
      place
        ? { kind: "group", path, place: place.id }
        : { kind: "group", path },
    );
  }

  function up() {
    if (view.kind !== "group") return;
    if (place && placeRoot(place, view.path) === view.path.toLowerCase())
      return setView({ kind: "place", id: place.id });
    const parent = parentPath(view.path);
    if (parent) openGroup(parent);
    else setView({ kind: "all" });
  }

  function setSectionBy(next: SectionBy) {
    localStorage.setItem(SECTION_KEY, next);
    setSectionState(next);
    settingsChanged();
  }

  function setShowProgress(on: boolean) {
    localStorage.setItem(PROGRESS_KEY, on ? "on" : "off");
    setShowProgressState(on);
    settingsChanged();
  }

  function setSort(next: SortKey) {
    localStorage.setItem(SORT_KEY, next);
    setSortState(next);
    settingsChanged();
  }

  function reorder(hash: string, target: string, after: boolean) {
    if (sort !== "manual" || search) return;
    const order = shown.map((book) => book.hash);
    const next = placeBook(order, hash, target, after);
    if (next === order) return;
    const updated = { ...orders, [scope]: next };
    localStorage.setItem(ORDER_KEY, JSON.stringify(updated));
    setOrders(updated);
    settingsChanged();
  }

  return {
    books,
    view,
    setView,
    search,
    setSearch,
    sort,
    setSort,
    sectionBy,
    setSectionBy,
    showProgress,
    setShowProgress,
    sections,
    tree,
    node,
    places,
    /** The place on screen, or the one the group on screen was opened in. */
    place,
    openGroup,
    up,
    shown,
    tiles,
    looseTiles,
    visible,
    title,
    reorder,
  };
}

export type LibraryView = ReturnType<typeof useLibraryView>;

/** The place's group that `path` is in (lower case), the deepest if it
 *  lists several, or null when the path is outside all of them. */
export function placeRoot(place: Place, path: string): string | null {
  const p = path.toLowerCase();
  let best: string | null = null;
  for (const g of place.groups) {
    const r = g.toLowerCase();
    if ((p === r || p.startsWith(`${r}/`)) && r.length > (best?.length ?? -1))
      best = r;
  }
  return best;
}
