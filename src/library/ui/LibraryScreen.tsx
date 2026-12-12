// The start screen: the library, with folders, shelves, tags and series.
import { useEffect, useRef, useState } from "react";
import { pickBook, type BookEntry } from "../books";
import {
  addPickedFolder,
  cancelPickedFolder,
  createShelf,
  pickLibraryFolder,
  rescanAll,
  type Preview,
} from "../library";
import { useLibrary } from "../useLibrary";
import { useRescanOnResume } from "../resumeRescan";
import { UpdateBanner } from "../../update/UpdateBanner";
import { useUpdate } from "../../update/useUpdate";
import { logFailure } from "../../util/log";
import { CatalogsView } from "../../catalog/CatalogsView";
import { SettingsView } from "../../settings/SettingsView";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { useLook } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { isAndroid } from "../../ui/platform";
import { usePullToRefresh } from "../../ui/usePullToRefresh";
import { PULL_TRIGGER } from "../../ui/pull";
import { AddBooksSheet } from "./AddBooksSheet";
import { BookDetails } from "./BookDetails";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { ImportDialog } from "./ImportDialog";
import { LibraryToolbar } from "./LibraryToolbar";
import { Sidebar } from "./Sidebar";
import { useLibraryView } from "./useLibraryView";
import { Welcome } from "./Welcome";
import "./library.css";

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
  const lv = useLibraryView(lib);
  const { view, viewState, setView, search, setSearch, books } = lv;
  const [detailsHash, setDetailsHash] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  // Android has no folder watcher: a pull from the top rescans every folder.
  const pull = usePullToRefresh(
    isAndroid &&
      active &&
      !drawer &&
      detailsHash === null &&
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

  const details = usePresence(detailsHash);
  const detailsBook = books.find((b) => b.hash === details.shown) ?? null;

  // Android back: closes what is open, then steps back to All books.
  useBackLayer(view.kind !== "all" || search !== "", () => {
    if (search) setSearch("");
    else if (view.kind === "group") setView({ kind: view.from });
    else if (view.kind === "settings" && view.category)
      setView({ kind: "settings" });
    else setView({ kind: "all" });
  });
  useBackLayer(drawer, () => setDrawer(false));
  useBackLayer(detailsHash !== null, () => setDetailsHash(null));
  useRescanOnResume();
  const cancelPreview = () => {
    setPreview(null);
    cancelPickedFolder().catch((e: unknown) =>
      logFailure("CANCEL_PICK_FAILED", e),
    );
  };
  useBackLayer(preview !== null, cancelPreview);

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
    return (
      <BookViews
        lv={lv}
        dir={lib.coverDir}
        onOpen={onOpen}
        onDetails={(b) => setDetailsHash(b.hash)}
      />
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
          <h1>
            {noLibrary && view.kind !== "catalogs" ? "Readmax" : lv.title}
          </h1>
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
        {showFind && <LibraryToolbar lv={lv} showSort={showSort} />}
        {(error ?? lib.error) && <p className="error">{error ?? lib.error}</p>}
        {content()}
      </main>
      {addSheet.shown && (
        <AddBooksSheet
          leaving={addSheet.leaving}
          onClose={() => setAdding(false)}
          onAddFolder={() => void addFolder()}
          onOpenFile={() => void openFile()}
        />
      )}
      {detailsBook && (
        <BookDetails
          key={detailsBook.hash}
          book={detailsBook}
          shelves={lib.shelves}
          dir={lib.coverDir}
          onOpen={onOpen}
          onClose={() => setDetailsHash(null)}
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
