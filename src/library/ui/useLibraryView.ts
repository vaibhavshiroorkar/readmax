import { useCallback, useEffect, useMemo, useState } from "react";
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
import {
  livePlaces,
  migratePlaces,
  orderInPlace,
  orderKey,
  placeView,
  type Place,
} from "../places";
import { libraryOrganizer, placeOrganizer } from "../organizer";
import { editPlaces, getPlaces, usePlaces } from "../placesStore";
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
  const libraryTree = useMemo(() => groupTree(lib.shelves), [lib.shelves]);
  const allPlaces = usePlaces();
  const places = useMemo(() => livePlaces(allPlaces), [allPlaces]);
  const loaded = lib.books !== null;
  // Places from before 0.4.44 listed library groups: copy them in, once the
  // groups they name have loaded.
  useEffect(() => {
    if (!loaded) return;
    const now = getPlaces();
    if (migratePlaces(now, libraryTree, books) !== now)
      editPlaces((all) => migratePlaces(all, libraryTree, books));
  }, [loaded, allPlaces, libraryTree, books]);
  const placeId =
    viewState.kind === "place"
      ? viewState.id
      : viewState.kind === "group"
        ? viewState.place
        : undefined;
  const place: Place | null = places.find((p) => p.id === placeId) ?? null;
  // In a place, its own groups and books stand in for the library's.
  const inside = useMemo(
    () => (place ? placeView(place, books) : null),
    [place, books],
  );
  const tree = inside ? inside.tree : libraryTree;
  const shelved = inside ? inside.books : books;
  const node =
    viewState.kind === "group" ? findGroup(tree, viewState.path) : null;
  const view = useMemo<View>(
    () =>
      viewState.kind === "group" && !node && place
        ? { kind: "place", id: place.id }
        : (viewState.kind === "group" && !node) ||
            (viewState.kind === "place" && !place)
          ? { kind: "all" }
          : viewState,
    [node, place, viewState],
  );
  const inPlace = view.kind === "place" ? place : null;
  // Inside a place, actions and hand order are the place's own.
  const org = useMemo(
    () => (place && inside ? placeOrganizer(place, inside) : libraryOrganizer),
    [place, inside],
  );
  const scope = node ? groupScope(node) : view.kind;
  /** A spot's hand order: the place keeps its own, so it syncs with it. */
  const orderOf = useCallback(
    (n: GroupNode | null): string[] | undefined =>
      place
        ? place.order[orderKey(n?.path ?? null)]
        : orders[n ? groupScope(n) : scope],
    [place, orders, scope],
  );
  const manualOrder = orderOf(node);
  const shown = useMemo(() => {
    // Grouped books live in their groups' tiles, not at the top level.
    const members =
      inPlace && inside
        ? search
          ? inside.books
          : inside.top
        : !node
          ? search || view.kind !== "all"
            ? books
            : ungrouped(books)
          : search
            ? booksUnder(shelved, node)
            : booksIn(shelved, node);
    const filter: View = inPlace ? { kind: "all" } : view;
    return booksFor(members, filter, search, sort, manualOrder);
  }, [inPlace, inside, shelved, node, books, view, search, sort, manualOrder]);
  const tiles = useMemo(() => {
    if (search || (view.kind !== "all" && !node && !inPlace)) return [];
    const sorted = booksFor(shelved, { kind: "all" }, "", sort);
    const level = node ? node.children : tree;
    // A tile previews its books in the order its opened group shows them.
    return groupTiles(level, sorted, 4, (n, own) =>
      booksFor(own, { kind: "all" }, "", sort, orderOf(n)),
    );
  }, [search, view.kind, node, inPlace, shelved, tree, sort, orderOf]);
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
    const parent = parentPath(view.path);
    if (parent) openGroup(parent);
    else setView(place ? { kind: "place", id: place.id } : { kind: "all" });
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
    if (place) {
      const path = node?.path ?? null;
      editPlaces((all) => orderInPlace(all, place.id, path, next, Date.now()));
      return;
    }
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
    /** The groups on screen: the place's own inside a place. */
    tree,
    /** The library's own groups, wherever the page is. */
    libraryTree,
    /** `books`, or inside a place its books with its own groups. */
    shelved,
    node,
    places,
    /** The place on screen, or the one the group on screen was opened in. */
    place,
    /** That place as the page shows it. */
    inside,
    /** Where group actions and drops land: the library or the place. */
    org,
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
