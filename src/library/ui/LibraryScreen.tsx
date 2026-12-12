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
  booksFor,
  groupSeries,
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
import { BookGrid, SeriesGrid } from "./BookGrid";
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

function loadSort(): SortKey {
  const s = localStorage.getItem(SORT_KEY);
  return s && s in SORT_LABELS ? (s as SortKey) : "title";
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
  const [view, setView] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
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
      view.kind !== "settings" &&
      view.kind !== "folders" &&
      view.kind !== "catalogs",
    () =>
      rescanAll(lib.folders.map((f) => f.id))
        .then(lib.reload)
        .catch((e: unknown) => setError(logFailure("REFRESH_FAILED", e))),
  );
  const [adding, setAdding] = useState(false);
  const addSheet = usePresence(adding || null);

  const books = useMemo(() => lib.books ?? [], [lib.books]);
  const shown = useMemo(
    () => booksFor(books, view, search, sort),
    [books, view, search, sort],
  );
  const series = useMemo(() => groupSeries(shown), [shown]);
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
    else if (view.kind === "seriesBooks") setView({ kind: "series" });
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
    view.kind === "seriesBooks"
      ? view.name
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
    if (view.kind === "series" && !search) {
      return series.length ? (
        <SeriesGrid
          groups={series}
          dir={lib.coverDir}
          onPick={(name) => setView({ kind: "seriesBooks", name })}
        />
      ) : (
        <p className="hint">
          No series yet. Readmax finds them in book metadata and in numbered
          file names.
        </p>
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
    view.kind !== "seriesBooks" &&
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
          {view.kind === "seriesBooks" && (
            <button
              className="icon-btn"
              aria-label="Back to series"
              onClick={() => setView({ kind: "series" })}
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
