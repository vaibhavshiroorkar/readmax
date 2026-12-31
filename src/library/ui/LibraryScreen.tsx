// The start screen: the library, with folders, shelves, tags and series.
import { useEffect, useMemo, useRef, useState } from "react";
import { pickBooks, type BookEntry } from "../books";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { backSteps, displayTitle, isPageView } from "../query";
import { Icon } from "../../ui/Icon";
import {
  addPickedFolder,
  cancelPickedFolder,
  pickLibraryFolder,
  rescanAll,
  type Preview,
} from "../library";
import { useLibrary } from "../useLibrary";
import { useProblems } from "../useProblems";
import { useRescanOnResume } from "../resumeRescan";
import { updateSnack } from "../../update/updateSnack";
import { useUpdate } from "../../update/useUpdate";
import { logFailure } from "../../util/log";
import { usePresence } from "../../ui/presence";
import { useLook } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { useSyncStatus } from "../../sync/useSync";
import { useSnackbar, useSnackFor } from "../../ui/Snackbar";
import { can } from "../../platform/abilities";
import { isAndroid } from "../../ui/platform";
import {
  droppedText,
  hoverText,
  useFileDrop,
  type Dropped,
} from "./useFileDrop";
import { useIncomingBooks } from "./useIncomingBooks";
import { usePullToRefresh } from "../../ui/usePullToRefresh";
import { AddBooksSheet } from "./AddBooksSheet";
import { BookDetails } from "./BookDetails";
import { FolderSetup } from "./FolderSetup";
import { useGroupMenu, type RunChange } from "./GroupMenu";
import { GroupPath } from "./GroupPath";
import { ImportDialog } from "./ImportDialog";
import { LibraryAppBar } from "./LibraryAppBar";
import { LibraryPage } from "./LibraryPage";
import { LibraryToolbar } from "./LibraryToolbar";
import { useNewGroup } from "./NewGroup";
import { PullIndicator } from "./PullIndicator";
import { SelectionBar } from "./SelectionBar";
import { Sidebar } from "./Sidebar";
import { PlacePicker } from "./PlacePicker";
import { useLibraryView } from "./useLibraryView";
import { fillGroup } from "../organizer";
import { booksIn } from "../groupTree";
import { fillPlace } from "../places";
import { editPlaces } from "../placesStore";
import { useSelection } from "./useSelection";
import { addToList, TiersView } from "../../tiers/TiersView";
import { useTierMenu } from "../../tiers/TierMenu";
import { useTiers } from "../../tiers/useTiers";
import "./library.css";

interface Props {
  /** False while a book covers the library. */
  active: boolean;
  onOpen: (entry: BookEntry) => void;
  /** A book opened from outside Readmax; offerAdd when it is in no
   *  library folder. */
  onOpenIncoming: (entry: BookEntry, offerAdd: boolean) => void;
  onBench?: () => void;
}

export function LibraryScreen({
  active,
  onOpen,
  onOpenIncoming,
  onBench,
}: Props) {
  const lib = useLibrary();
  const problems = useProblems(lib.books);
  const tiers = useTiers();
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
  const { view, setView, search, setSearch, books } = lv;
  // Null on every other page, and once another device deleted the list.
  const tierList =
    (view.kind === "tiers" &&
      tiers.data?.lists.find((l) => l.id === view.list)) ||
    null;
  // Selected books still in the library: a rescan may have dropped some.
  const chosen = useMemo(
    () => lv.shelved.filter((b) => sel.picked.has(b.hash)),
    [lv.shelved, sel.picked],
  );
  const selecting = chosen.length > 0;
  // Notices and errors show in one snackbar at the bottom, over the page.
  const snack = useSnackbar();
  const setNotice = (text: string | null) => {
    if (text) snack.show({ text });
  };
  const setError = (text: string | null) => {
    if (text) snack.show({ key: "error", text, tone: "error" });
    else snack.dismiss("error");
  };
  useSnackFor(
    snack,
    "library-error",
    lib.error ? { text: lib.error, tone: "error" } : null,
  );
  useSnackFor(
    snack,
    "tiers-error",
    tiers.error ? { text: tiers.error, tone: "error" } : null,
  );
  useSnackFor(
    snack,
    "update",
    update.hidden
      ? null
      : updateSnack(update.state, () => void update.install(), update.dismiss),
  );
  const { movedTo } = useSyncStatus();
  const [movedClosed, setMovedClosed] = useState(false);
  useSnackFor(
    snack,
    "moved",
    movedTo && !movedClosed
      ? {
          text: `Your library moved to ${movedTo}. Switch this device in Account.`,
          sticky: true,
          onClose: () => setMovedClosed(true),
        }
      : null,
  );
  const [requestedDetails, setRequestedDetails] = useState<{
    hash: string;
  } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drawer, setDrawer] = useState(false);
  // Android has no folder watcher: a pull from the top rescans every folder.
  const pull = usePullToRefresh(
    isAndroid &&
      active &&
      !drawer &&
      !selecting &&
      requestedDetails === null &&
      !isPageView(view),
    () =>
      rescanAll(lib.folders.map((f) => f.id))
        .then(lib.reload)
        .catch((e: unknown) => setError(logFailure("REFRESH_FAILED", e))),
  );
  const [adding, setAdding] = useState(false);
  const [filling, setFilling] = useState(false);
  const fillSheet = usePresence(filling || null);
  const addSheet = usePresence(adding || null);

  const details = usePresence(requestedDetails);
  const detailsBook = books.find((b) => b.hash === details.shown?.hash) ?? null;

  // Android back: closes what is open, then steps back to All books.
  useBackLayer(
    view.kind !== "all" || search !== "",
    () => {
      if (search) setSearch("");
      else if (view.kind === "group") lv.up();
      else if (tierList) setView({ kind: "tiers" });
      else if (
        view.kind === "settings" &&
        view.category !== undefined &&
        view.category !== "account"
      )
        setView({ kind: "settings" });
      else setView({ kind: "all" });
    },
    {
      page: true,
      steps: backSteps(
        view.kind === "tiers" && !tierList ? { kind: "tiers" } : view,
        search,
      ),
    },
  );
  useBackLayer(drawer, () => setDrawer(false));
  useBackLayer(requestedDetails !== null, () => setRequestedDetails(null));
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
  /** Says what arrived. A single book that was there already can be opened. */
  const sayAdded = (d: Dropped) => {
    const bookOf = (hash: string) => books.find((b) => b.hash === hash);
    const said = droppedText(d, (hash) => {
      const book = bookOf(hash);
      return book ? displayTitle(book) : null;
    });
    const there = d.already.length === 1 ? bookOf(d.already[0].hash) : null;
    if (said.notice)
      snack.show({
        text: said.notice,
        action: there ? { label: "Open", run: () => onOpen(there) } : undefined,
      });
    setError(said.error);
  };
  const addFile = () =>
    attempt("PICK_FAILED", async () => {
      const { added, already, failed } = await pickBooks();
      if (added.length) {
        bookSyncSoon();
        await lib.reload();
        setView({ kind: view.kind === "files" ? "files" : "all" });
      }
      // In the apps a failed file is now listed under Library problems.
      else if (failed.length) await lib.reload();
      sayAdded({ added, already, failed, copied: [], skipped: [] });
    });

  const hovering = hoverText(
    useFileDrop(
      (d) =>
        void attempt("DROP_FAILED", async () => {
          if (d.added.length || d.copied.length) {
            bookSyncSoon();
            await lib.reload();
            setView({ kind: view.kind === "files" ? "files" : "all" });
          } else if (d.failed.length) await lib.reload();
          sayAdded(d);
        }),
    ),
  );

  useIncomingBooks((plan) => {
    if (plan.open) {
      void lib.reload();
      onOpenIncoming(plan.open, plan.offerAdd);
    }
    setNotice(plan.notice);
    if (plan.error) setError(plan.error);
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

  const { org } = lv;
  const groupMenu = useGroupMenu({
    tree: lv.tree,
    books: lv.shelved,
    org,
    viewing: lv.node?.path ?? null,
    run,
    onOpen: lv.openGroup,
    onGone: () =>
      setView(lv.place ? { kind: "place", id: lv.place.id } : { kind: "all" }),
    place: lv.place,
    say: setNotice,
  });
  /** Says what a change to a place did and ends selecting. */
  const say = (text: string) => {
    sel.clear();
    setNotice(text);
  };
  const newGroup = useNewGroup({ tree: lv.tree, parent: lv.node, run, org });

  const changeTiers = (change: () => Promise<void>) =>
    attempt("CHANGE_TIER_LIST_FAILED", () => tiers.change(change));
  const tierMenu = useTierMenu({
    list: tierList,
    change: changeTiers,
    say: setNotice,
    onGone: () => setView({ kind: "tiers" }),
  });

  // The browser's own space always counts as a folder.
  const noLibrary =
    lib.books !== null &&
    books.length === 0 &&
    (lib.folders.length === 0 || !can.folders);

  const showFind = !isPageView(view) && !noLibrary;
  const showPath =
    view.kind === "all" || view.kind === "group" || view.kind === "place";
  const place = lv.place;
  // Folders says "Use + to add a folder", so + stays on that page.
  const inFolders = view.kind === "settings" && view.category === "folders";
  // An open site would cover +, and + would cover the end of a feed.
  const showAdd =
    (view.kind !== "settings" || inFolders) &&
    view.kind !== "internet" &&
    // My files has its own +: add files or a folder where it is.
    view.kind !== "files" &&
    view.kind !== "tiers" &&
    !selecting &&
    !drawer;

  return (
    <div className="lib" data-selecting={selecting || undefined}>
      {hovering && (
        <div className="file-drop" role="status">
          <p>{hovering}</p>
        </div>
      )}
      <Sidebar
        problems={problems.count}
        hasFavourites={books.some((b) => b.favourite)}
        view={view}
        progress={lib.progress}
        open={drawer}
        onClose={() => setDrawer(false)}
        onView={(v) => {
          setView(v);
          setDrawer(false);
        }}
        onBench={onBench}
      />
      <main className="lib-main">
        <PullIndicator pull={pull} />
        {selecting ? (
          <SelectionBar
            selected={chosen}
            onDetails={(hash) => {
              sel.clear();
              setRequestedDetails({ hash });
            }}
            visible={lv.visible}
            shelf={lv.node?.shelf ?? null}
            tree={lv.tree}
            onSelectAll={() => sel.selectAll(lv.visible)}
            onCancel={sel.clear}
            run={run}
            org={org}
            place={place}
            path={lv.node?.path ?? null}
            say={say}
            tierLists={tiers.data?.lists ?? []}
            onTierList={(to, hashes) =>
              void changeTiers(async () => say(await addToList(to, hashes)))
            }
          />
        ) : (
          <LibraryAppBar
            lv={lv}
            onBack={
              tierList
                ? {
                    label: "Back to Tier lists",
                    run: () => setView({ kind: "tiers" }),
                  }
                : undefined
            }
            end={tierMenu.button}
            onMenu={() => setDrawer(true)}
            path={
              tierList ? (
                <h1>{tierList.name}</h1>
              ) : showPath && lv.node ? (
                <GroupPath
                  current={lv.node}
                  root={place ? { label: place.name, skip: 0 } : undefined}
                  onAll={() =>
                    setView(
                      place ? { kind: "place", id: place.id } : { kind: "all" },
                    )
                  }
                  onOpen={lv.openGroup}
                />
              ) : undefined
            }
          />
        )}
        {showFind && (
          <LibraryToolbar
            key={view.kind}
            lv={lv}
            showOptions={view.kind !== "files"}
          />
        )}
        <LibraryPage
          lv={lv}
          lib={lib}
          updates={update}
          noLibrary={noLibrary}
          selected={sel.picked}
          onSelect={(b, range) => sel.select(b.hash, range)}
          onOpen={onOpen}
          onDetails={(b) => setRequestedDetails({ hash: b.hash })}
          onGroupMenu={groupMenu.show}
          run={run}
          covered={drawer || !active}
          problems={problems}
          onAddFolder={() => void addFolder()}
          onAddFile={() => void addFile()}
          snack={snack}
          tiersPage={
            tiers.data && (
              <TiersView
                tiers={tiers.data}
                list={tierList}
                books={books}
                dir={lib.coverDir}
                change={changeTiers}
                say={setNotice}
                onOpen={onOpen}
                onDetails={(b) => setRequestedDetails({ hash: b.hash })}
                onList={(list) => setView({ kind: "tiers", list })}
              />
            )
          }
        />
      </main>
      {showAdd && (
        <button
          className="primary add-books"
          aria-label="Add books"
          title="Add books"
          onClick={() => setAdding(true)}
        >
          <Icon name="plus" size={26} />
        </button>
      )}
      {addSheet.shown && (
        <AddBooksSheet
          leaving={addSheet.leaving}
          onClose={() => setAdding(false)}
          onAddFolder={can.folders ? () => void addFolder() : undefined}
          onAddFile={() => void addFile()}
          onNewGroup={showPath ? newGroup.show : undefined}
          onFromLibrary={
            view.kind === "place" || lv.node
              ? () => setFilling(true)
              : undefined
          }
          fromLibraryGroups={view.kind === "place"}
          onOnline={
            can.catalogs
              ? () => setView({ kind: "internet", part: "catalogs" })
              : undefined
          }
        />
      )}
      {detailsBook && (
        <BookDetails
          key={detailsBook.hash}
          book={detailsBook}
          dir={lib.coverDir}
          onClose={() => setRequestedDetails(null)}
          onChanged={lib.reload}
          leaving={details.leaving}
        />
      )}
      {fillSheet.shown && lv.node && (
        <PlacePicker
          key={lv.node.path}
          title={`Add to ${lv.node.name}`}
          initial={booksIn(lv.shelved, lv.node).map((b) => b.hash)}
          tree={null}
          books={books}
          leaving={fillSheet.leaving}
          onClose={() => setFilling(false)}
          onDone={(fill) => {
            setFilling(false);
            const node = lv.node;
            if (!node) return;
            const before = booksIn(lv.shelved, node).map((b) => b.hash);
            // What to say is known only once the change has run.
            let said = "";
            run(
              async () => {
                said = await fillGroup(org, node, before, fill.books);
              },
              "",
              () => setNotice(said),
            );
          }}
        />
      )}
      {fillSheet.shown && !lv.node && place && (
        <PlacePicker
          title={`Add to ${place.name}`}
          initial={place.books}
          tree={lv.libraryTree}
          books={books}
          leaving={fillSheet.leaving}
          onClose={() => setFilling(false)}
          onDone={(fill) => {
            setFilling(false);
            editPlaces((all) => fillPlace(all, place.id, fill, Date.now()));
          }}
        />
      )}
      {groupMenu.sheets}
      {newGroup.sheet}
      {tierMenu.sheets}
      {preview && (
        <ImportDialog
          preview={preview}
          onCancel={cancelPreview}
          onConfirm={() =>
            void attempt("ADD_FOLDER_FAILED", async () => {
              setPreview(null);
              await addPickedFolder();
              await lib.reload();
              if (!inFolders && view.kind !== "files") setView({ kind: "all" });
            })
          }
        />
      )}
      {can.folders && <FolderSetup onAdded={lib.reload} />}
      {active && snack.element}
    </div>
  );
}
