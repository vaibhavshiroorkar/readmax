import { useMemo, useState } from "react";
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
import { categoryLabel } from "../../settings/categories";

const SORT_KEY = "readmax.librarySort.v2";
const SECTION_KEY = "readmax.sectionBy";
const LEGACY_GROUP_KEY = "readmax.groupBy";
const ORDER_KEY = "readmax.libraryOrder";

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
  files: "My files",
  duplicates: "Duplicates",
  missing: "Missing files",
  catalogs: "Online library",
  internet: "Internet",
  settings: "Settings",
};

export function useLibraryView(lib: LibraryState, onLeave: () => void) {
  const [viewState, setViewState] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const [sectionBy, setSectionState] = useState<SectionBy>(loadSection);
  const [orders, setOrders] = useState(loadOrder);

  const books = useMemo(() => lib.books ?? [], [lib.books]);
  const tree = useMemo(() => groupTree(lib.shelves), [lib.shelves]);
  const node =
    viewState.kind === "group" ? findGroup(tree, viewState.path) : null;
  const view = useMemo<View>(
    () => (viewState.kind === "group" && !node ? { kind: "all" } : viewState),
    [node, viewState],
  );
  const scope = node ? groupScope(node) : view.kind;
  const manualOrder = orders[scope];
  const shown = useMemo(() => {
    // Grouped books live in their groups' tiles, not at the top level.
    const members = !node
      ? search || view.kind !== "all"
        ? books
        : ungrouped(books)
      : search
        ? booksUnder(books, node)
        : booksIn(books, node);
    return booksFor(members, view, search, sort, manualOrder);
  }, [node, books, view, search, sort, manualOrder]);
  const tiles = useMemo(() => {
    if (search || (view.kind !== "all" && !node)) return [];
    const sorted = booksFor(books, { kind: "all" }, "", sort);
    // A tile previews its books in the order its opened group shows them.
    return groupTiles(node ? node.children : tree, sorted, 4, (n, own) =>
      booksFor(own, { kind: "all" }, "", sort, orders[groupScope(n)]),
    );
  }, [search, view.kind, node, books, tree, sort, orders]);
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
  const title =
    view.kind === "settings" && view.category
      ? categoryLabel(view.category)
      : TITLES[view.kind];

  function setView(next: View) {
    onLeave();
    setSearch("");
    setViewState(next);
  }

  function openGroup(path: string) {
    setView({ kind: "group", path });
  }

  function up() {
    if (view.kind !== "group") return;
    const parent = parentPath(view.path);
    if (parent) openGroup(parent);
    else setView({ kind: "all" });
  }

  function setSectionBy(next: SectionBy) {
    localStorage.setItem(SECTION_KEY, next);
    setSectionState(next);
  }

  function setSort(next: SortKey) {
    localStorage.setItem(SORT_KEY, next);
    setSortState(next);
  }

  function reorder(hash: string, target: string, after: boolean) {
    if (sort !== "manual" || search) return;
    const order = shown.map((book) => book.hash);
    const next = placeBook(order, hash, target, after);
    if (next === order) return;
    const updated = { ...orders, [scope]: next };
    localStorage.setItem(ORDER_KEY, JSON.stringify(updated));
    setOrders(updated);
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
    sections,
    tree,
    node,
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
