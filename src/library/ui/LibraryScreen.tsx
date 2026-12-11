// The start screen: the library, with folders, shelves, tags and series.
import { useMemo, useState } from "react";
import { pickBook, type BookEntry } from "../books";
import {
  addPickedFolder,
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
import { UpdateBanner } from "../../update/UpdateBanner";
import { useUpdate } from "../../update/useUpdate";
import { logFailure } from "../../util/log";
import { BookDetails } from "./BookDetails";
import { BookGrid, SeriesGrid } from "./BookGrid";
import { FoldersView } from "./FoldersView";
import { ImportDialog } from "./ImportDialog";
import { Icon } from "./Icon";
import { Sidebar } from "./Sidebar";
import { Welcome } from "./Welcome";
import "./library.css";

const SORT_KEY = "readmax.librarySort.v1";

function loadSort(): SortKey {
  const s = localStorage.getItem(SORT_KEY);
  return s && s in SORT_LABELS ? (s as SortKey) : "title";
}

interface Props {
  onOpen: (entry: BookEntry) => void;
  onBench?: () => void;
}

export function LibraryScreen({ onOpen, onBench }: Props) {
  const lib = useLibrary();
  const update = useUpdate();
  const [view, setView] = useState<View>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<SortKey>(loadSort);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  const selectedBook = books.find((b) => b.hash === selected) ?? null;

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
          : {
              all: "Library",
              reading: "Continue reading",
              series: "Series",
              duplicates: "Duplicates",
              missing: "Missing files",
              folders: "Folders and rules",
            }[view.kind];

  const noLibrary =
    lib.books !== null && lib.folders.length === 0 && books.length === 0;

  function content() {
    if (view.kind === "folders")
      return (
        <FoldersView
          folders={lib.folders}
          lastReport={lib.lastReport}
          onAdd={() => void addFolder()}
          onChanged={lib.reload}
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
          No series yet. ReadMax finds them in book metadata and in numbered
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

  return (
    <div className="lib">
      <Sidebar
        books={books}
        shelves={lib.shelves}
        folderCount={lib.folders.length}
        view={view}
        progress={lib.progress}
        version={update.version}
        onView={(v) => {
          setView(v);
          setSearch("");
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
        <UpdateBanner state={update.state} onInstall={update.install} />
        <header className="toolbar">
          {view.kind === "seriesBooks" && (
            <button
              className="toolbar-back"
              onClick={() => setView({ kind: "series" })}
            >
              Series
            </button>
          )}
          {noLibrary ? <span className="toolbar-fill" /> : <h1>{title}</h1>}
          {view.kind !== "folders" && !noLibrary && (
            <>
              <label className="toolbar-search">
                <Icon name="search" />
                <input
                  type="search"
                  value={search}
                  placeholder="Search title, author, series, tag"
                  aria-label="Search the library"
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              {view.kind !== "seriesBooks" &&
                view.kind !== "reading" &&
                view.kind !== "series" && (
                  <select
                    value={sort}
                    aria-label="Sort by"
                    onChange={(e) => setSort(e.target.value as SortKey)}
                  >
                    {Object.entries(SORT_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              <button className="with-icon" onClick={() => void openFile()}>
                <Icon name="file" />
                Open a file
              </button>
            </>
          )}
        </header>
        {(error ?? lib.error) && <p className="error">{error ?? lib.error}</p>}
        {content()}
      </main>
      {selectedBook && (
        <BookDetails
          key={selectedBook.hash}
          book={selectedBook}
          shelves={lib.shelves}
          dir={lib.coverDir}
          onOpen={onOpen}
          onClose={() => setSelected(null)}
          onChanged={lib.reload}
        />
      )}
      {preview && (
        <ImportDialog
          preview={preview}
          onCancel={() => setPreview(null)}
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
