// The start screen: the library, with folders, shelves, tags and series.
import { useEffect, useMemo, useRef, useState } from "react";
import { pickBook, type BookEntry } from "../books";
import {
  addPickedFolder,
  cancelPickedFolder,
  createShelf,
  pickLibraryFolder,
  type Preview,
} from "../library";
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
import { useLibrary } from "../useLibrary";
import { useRescanOnResume } from "../resumeRescan";
import { UpdateBanner } from "../../update/UpdateBanner";
import { useUpdate } from "../../update/useUpdate";
import { logFailure } from "../../util/log";
import { CatalogsView } from "../../catalog/CatalogsView";
import { BookDetails } from "./BookDetails";
import { BookGrid, GroupGrid } from "./BookGrid";
import { FoldersView } from "./FoldersView";
import { categoryLabel } from "../../settings/categories";
import { SettingsView } from "../../settings/SettingsView";
import { ImportDialog } from "./ImportDialog";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import { usePresence } from "../../ui/presence";
import { useLook } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { isAndroid } from "../../ui/platform";
import { usePullToRefresh } from "../../ui/usePullToRefresh";
import { PULL_TRIGGER } from "../../ui/pull";
import { rescanAll } from "../library";
import { Sidebar } from "./Sidebar";
import { Welcome } from "./Welcome";
import "./library.css";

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

interface Props {
  /** False while a book covers the library. */
  active: boolean;
  onOpen: (entry: BookEntry) => void;
  onBench?: () => void;
}

export function LibraryScreen({ active, onOpen, onBench }: Props) {
  const lib = useLibrary();
  const { dark } = useLook();
  // The library page colors in library.css.
  useSystemBars(dark ? "#0f1012" : "#ffffff", !dark, active);
  // Back from a book: its progress and "Continue reading" changed.
  const { reload } = lib;
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) void reload();
    wasActive.current = active;
  }, [active, reload]);
  const update = useUpdate();
  const [viewState, setView] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const [groupBy, setGroupByState] = useState<GroupBy>(loadGroupBy);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  // Android has no folder watcher: a pull from the top rescans every folder.
  const pull = usePullToRefresh(
    isAndroid &&
      active &&
      !drawer &&
      selected === null &&
      viewState.kind !== "settings" &&
      viewState.kind !== "folders" &&
      viewState.kind !== "catalogs",
    () =>
      rescanAll(lib.folders.map((f) => f.id))
        .then(lib.reload)
        .catch((e: unknown) => setError(logFailure("REFRESH_FAILED", e))),
  );
  const [adding, setAdding] = useState(false);
  const addSheet = usePresence(adding || null);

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
  const details = usePresence(selected);
  const selectedBook = books.find((b) => b.hash === details.shown) ?? null;

  // Android back: closes what is open, then steps back to All books.
  useBackLayer(view.kind !== "all" || search !== "", () => {
    if (search) setSearch("");
    else if (view.kind === "group") setView({ kind: view.from });
    else if (view.kind === "settings" && view.category)
      setView({ kind: "settings" });
    else setView({ kind: "all" });
  });
  useBackLayer(drawer, () => setDrawer(false));
  useBackLayer(selected !== null, () => setSelected(null));
  useRescanOnResume();
  const cancelPreview = () => {
    setPreview(null);
    cancelPickedFolder().catch((e: unknown) =>
      logFailure("CANCEL_PICK_FAILED", e),
    );
  };
  useBackLayer(preview !== null, cancelPreview);

  function setGroupBy(g: GroupBy) {
    localStorage.setItem(GROUP_KEY, g);
    setGroupByState(g);
  }

  function setSort(s: SortKey) {
    localStorage.setItem(SORT_KEY, s);
    setSortState(s);
  }

  async function attempt(tag: string, action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(logFailure(tag, e));
    }
  }

  const addFolder = () =>
    attempt("PICK_FOLDER_FAILED", async () =>
      setPreview(await pickLibraryFolder()),
    );
  const openFile = () =>
    attempt("PICK_FAILED", async () => {
      const entry = await pickBook();
      if (entry) onOpen(entry);
    });

  const title =
    view.kind === "group"
      ? (opened?.name ?? "")
      : view.kind === "shelf"
        ? (lib.shelves.find((s) => s.id === view.id)?.name ?? "Shelf")
        : view.kind === "tag"
          ? `Tagged ${view.tag}`
          : view.kind === "settings" && view.category
            ? categoryLabel(view.category)
            : {
                all: "Library",
                reading: "Continue reading",
                series: "Series",
                duplicates: "Duplicates",
                missing: "Missing files",
                folders: "Folders and rules",
                catalogs: "Catalogs",
                settings: "Settings",
              }[view.kind];

  const noLibrary =
    lib.books !== null && lib.folders.length === 0 && books.length === 0;

  const continueRow = (
    <section className="shelf-section" aria-labelledby="continue-head">
      <h2 id="continue-head">Continue reading</h2>
      <BookGrid
        books={reading}
        dir={lib.coverDir}
        onOpen={onOpen}
        onDetails={(b) => setSelected(b.hash)}
        variant="row"
      />
    </section>
  );

  function content() {
    if (view.kind === "settings")
      return (
        <SettingsView
          version={update.version}
          category={view.category}
          onCategory={(category) => setView({ kind: "settings", category })}
          onFolders={() => setView({ kind: "folders" })}
        />
      );
    if (view.kind === "folders")
      return (
        <FoldersView
          folders={lib.folders}
          lastReport={lib.lastReport}
          onAdd={() => void addFolder()}
          onChanged={lib.reload}
        />
      );
    if (view.kind === "catalogs")
      return (
        <CatalogsView
          folders={lib.folders}
          onAddFolder={() => void addFolder()}
        />
      );
    if (lib.books === null) return null;
    if (noLibrary)
      return (
        <Welcome
          onAddFolder={() => void addFolder()}
          onOpenFile={() => void openFile()}
        />
      );
    if (tiles) {
      if (view.kind === "series" && tiles.groups.length === 0)
        return (
          <p className="hint">
            No series yet. Readmax finds them in book metadata and in numbered
            file names.
          </p>
        );
      return (
        <>
          {home && reading.length > 0 && continueRow}
          <section className="shelf-section" aria-labelledby="groups-head">
            <h2 id="groups-head">
              {GROUP_BY_LABELS[by]}{" "}
              <span className="count">{tiles.groups.length}</span>
            </h2>
            <GroupGrid
              groups={tiles.groups}
              dir={lib.coverDir}
              onPick={(g) =>
                setView({
                  kind: "group",
                  by: by as Exclude<GroupBy, "none">,
                  key: g.key,
                  from: view.kind === "series" ? "series" : "all",
                })
              }
            />
          </section>
          {tiles.rest.length > 0 && (
            <section className="shelf-section" aria-labelledby="rest-head">
              <h2 id="rest-head">
                {tiles.restLabel}{" "}
                <span className="count">{tiles.rest.length}</span>
              </h2>
              <BookGrid
                books={tiles.rest}
                dir={lib.coverDir}
                onOpen={onOpen}
                onDetails={(b) => setSelected(b.hash)}
              />
            </section>
          )}
        </>
      );
    }
    if (shown.length === 0)
      return (
        <p className="hint">
          {search ? `Nothing matches "${search}".` : "Nothing here yet."}
        </p>
      );
    const grid = (
      <BookGrid
        books={shown}
        dir={lib.coverDir}
        onOpen={onOpen}
        onDetails={(b) => setSelected(b.hash)}
      />
    );
    if (!home || reading.length === 0) return grid;
    return (
      <>
        {continueRow}
        <section className="shelf-section" aria-labelledby="all-head">
          <h2 id="all-head">
            All books <span className="count">{shown.length}</span>
          </h2>
          {grid}
        </section>
      </>
    );
  }

  const showFind =
    view.kind !== "folders" &&
    view.kind !== "settings" &&
    view.kind !== "catalogs" &&
    !noLibrary;
  const showSort =
    showFind &&
    !(view.kind === "group" && view.by === "series") &&
    view.kind !== "reading" &&
    view.kind !== "series";

  return (
    <div className="lib">
      <Sidebar
        books={books}
        shelves={lib.shelves}
        folderCount={lib.folders.length}
        view={view}
        progress={lib.progress}
        version={update.version}
        open={drawer}
        onClose={() => setDrawer(false)}
        onView={(v) => {
          setView(v);
          setSearch("");
          setDrawer(false);
        }}
        onCreateShelf={(name) =>
          void attempt("CREATE_SHELF_FAILED", async () => {
            const shelf = await createShelf(name);
            await lib.reload();
            setView({ kind: "shelf", id: shelf.id });
          })
        }
        onBench={onBench}
      />
      <main className="lib-main">
        {(pull.offset > 0 || pull.refreshing) && (
          <div
            className={pull.refreshing ? "pull refreshing" : "pull"}
            style={{
              translate: `-50% ${pull.offset}px`,
              opacity: Math.min(1, pull.offset / PULL_TRIGGER),
            }}
            role="status"
            aria-label={
              pull.refreshing
                ? "Checking your folders for new books"
                : "Pull to check your folders"
            }
          >
            <span style={{ rotate: `${pull.offset * 3}deg` }}>
              <Icon name="refresh" size={22} />
            </span>
          </div>
        )}
        <header className="appbar">
          <button
            className="icon-btn appbar-menu"
            aria-label="Open the menu"
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" size={24} />
          </button>
          {view.kind === "settings" && view.category && (
            <button
              className="icon-btn"
              aria-label="Back to Settings"
              onClick={() => setView({ kind: "settings" })}
            >
              <Icon name="back" size={24} />
            </button>
          )}
          {view.kind === "group" && (
            <button
              className="icon-btn"
              aria-label={view.from === "series" ? "Back to series" : "Back"}
              onClick={() => setView({ kind: view.from })}
            >
              <Icon name="back" size={24} />
            </button>
          )}
          <h1>{noLibrary && view.kind !== "catalogs" ? "Readmax" : title}</h1>
          {!noLibrary &&
            view.kind !== "settings" &&
            view.kind !== "catalogs" && (
              <button
                className="primary add-books"
                onClick={() => setAdding(true)}
              >
                <Icon name="plus" size={22} />
                Add books
              </button>
            )}
        </header>
        <UpdateBanner state={update.state} onInstall={update.install} />
        {showFind && (
          <label className="search-field">
            <Icon name="search" />
            <input
              type="search"
              value={search}
              placeholder="Search title, author, series, tag"
              aria-label="Search the library"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        )}
        {showSort && (
          <div className="chips" role="group" aria-label="Sort by">
            {view.kind === "all" && !search && (
              <label
                className="chip group-chip"
                data-on={groupBy !== "none" || undefined}
              >
                Group:
                <select
                  value={groupBy}
                  aria-label="Group by"
                  onChange={(e) => setGroupBy(e.target.value as GroupBy)}
                >
                  {Object.entries(GROUP_BY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <button
                key={k}
                className="chip"
                aria-pressed={sort === k}
                onClick={() => setSort(k as SortKey)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {(error ?? lib.error) && <p className="error">{error ?? lib.error}</p>}
        {content()}
      </main>
      {addSheet.shown && (
        <Sheet
          title="Add books"
          onClose={() => setAdding(false)}
          leaving={addSheet.leaving}
        >
          <button
            className="sheet-option"
            onClick={() => {
              setAdding(false);
              void addFolder();
            }}
          >
            <Icon name="folder" size={24} />
            <span>
              Add a folder
              <small>Readmax watches it and picks up new books.</small>
            </span>
          </button>
          <button
            className="sheet-option"
            onClick={() => {
              setAdding(false);
              void openFile();
            }}
          >
            <Icon name="file" size={24} />
            <span>
              Open a file
              <small>One book, opened now.</small>
            </span>
          </button>
        </Sheet>
      )}
      {selectedBook && (
        <BookDetails
          key={selectedBook.hash}
          book={selectedBook}
          shelves={lib.shelves}
          dir={lib.coverDir}
          onOpen={onOpen}
          onClose={() => setSelected(null)}
          onChanged={lib.reload}
          leaving={details.leaving}
        />
      )}
      {preview && (
        <ImportDialog
          preview={preview}
          onCancel={cancelPreview}
          onConfirm={() =>
            void attempt("ADD_FOLDER_FAILED", async () => {
              setPreview(null);
              await addPickedFolder();
              await lib.reload();
              setView({ kind: "all" });
            })
          }
        />
      )}
    </div>
  );
}
