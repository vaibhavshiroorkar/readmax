// The start screen: the library, with folders, shelves, tags and series.
import { useEffect, useMemo, useRef, useState } from "react";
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
import { usePresence } from "../../ui/presence";
import { useLook } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { useNotice } from "../../ui/useNotice";
import { isAndroid } from "../../ui/platform";
import { usePullToRefresh } from "../../ui/usePullToRefresh";
import { AddBooksSheet } from "./AddBooksSheet";
import { BookDetails } from "./BookDetails";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { useGroupMenu } from "./GroupMenu";
import type { RunChange } from "./GroupView";
import { ImportDialog } from "./ImportDialog";
import { LibraryAppBar } from "./LibraryAppBar";
import { LibraryToolbar } from "./LibraryToolbar";
import { PullIndicator } from "./PullIndicator";
import { SelectionBar } from "./SelectionBar";
import { Sidebar } from "./Sidebar";
import { useLibraryView } from "./useLibraryView";
import { useSelection } from "./useSelection";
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
  // Back from a book: its progress and its place in Recently read changed.
  const { reload } = lib;
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) void reload();
    wasActive.current = active;
  }, [active, reload]);
  const update = useUpdate();
  const sel = useSelection();
  const lv = useLibraryView(lib, sel.clear);
  const { view, viewState, setView, search, setSearch, books } = lv;
  // Selected books still in the library: a rescan may have dropped some.
  const chosen = useMemo(
    () => books.filter((b) => sel.picked.has(b.hash)).map((b) => b.hash),
    [books, sel.picked],
  );
  const selecting = chosen.length > 0;
  const [notice, setNotice] = useNotice();
  const [detailsHash, setDetailsHash] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  // Android has no folder watcher: a pull from the top rescans every folder.
  const pull = usePullToRefresh(
    isAndroid &&
      active &&
      !drawer &&
      !selecting &&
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
    else if (view.kind === "group") lv.up();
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
    setNotice(null);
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

  /** Applies a change to the groups, reloads, ends selecting, says `done`. */
  const run: RunChange = (change, done, after) =>
    void attempt("CHANGE_GROUPS_FAILED", async () => {
      await change();
      await lib.reload();
      sel.clear();
      setNotice(done);
      after?.();
    });

  /** Opens one of your groups from the side menu or a group's menu. */
  const openGroup = (path: string) => {
    lv.openGroup(path);
    setSearch("");
    setDrawer(false);
  };
  const groupMenu = useGroupMenu({
    tree: lv.tree,
    viewing: lv.node?.path ?? null,
    run,
    onOpen: openGroup,
    onGone: () => setView({ kind: "all" }),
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
        selected={sel.picked}
        onSelect={(b, range) => sel.select(b.hash, range)}
        run={run}
        onGroupMenu={groupMenu.show}
      />
    );
  }

  const showFind =
    view.kind !== "folders" &&
    view.kind !== "settings" &&
    view.kind !== "catalogs" &&
    !noLibrary;
  const showSort = showFind && !(view.kind === "group" && view.by === "series");

  return (
    <div className="lib" data-selecting={selecting || undefined}>
      <Sidebar
        books={books}
        tree={lv.tree}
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
        onOpenGroup={openGroup}
        onCreateGroup={(name) =>
          void attempt("CREATE_SHELF_FAILED", async () => {
            const group = await createShelf(name);
            await lib.reload();
            lv.openGroup(group.name);
          })
        }
        onGroupMenu={groupMenu.show}
        onBench={onBench}
      />
      <main className="lib-main">
        <PullIndicator pull={pull} />
        {selecting ? (
          <SelectionBar
            hashes={chosen}
            visible={(lv.tiles ? lv.tiles.rest : lv.shown).map((b) => b.hash)}
            shelf={lv.node?.shelf ?? null}
            tree={lv.tree}
            onSelectAll={() =>
              sel.selectAll(
                (lv.tiles ? lv.tiles.rest : lv.shown).map((b) => b.hash),
              )
            }
            onCancel={sel.clear}
            run={run}
          />
        ) : (
          <LibraryAppBar
            lv={lv}
            noLibrary={noLibrary}
            onMenu={() => setDrawer(true)}
            onAdd={() => setAdding(true)}
          />
        )}
        <UpdateBanner state={update.state} onInstall={update.install} />
        {showFind && <LibraryToolbar lv={lv} showSort={showSort} />}
        {(error ?? lib.error) && <p className="error">{error ?? lib.error}</p>}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {content()}
      </main>
      {addSheet.shown && (
        <AddBooksSheet
          leaving={addSheet.leaving}
          onClose={() => setAdding(false)}
          onAddFolder={() => void addFolder()}
          onOpenFile={() => void openFile()}
          onOnline={() => setView({ kind: "catalogs" })}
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
      {groupMenu.sheets}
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
