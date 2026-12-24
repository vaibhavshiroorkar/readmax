// The reading screen: the book, its bars and sheets, taps, keys and the
// saved place.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { BookEntry } from "../../library/books";
import { displayTitle } from "../../library/query";
import { logFailure } from "../../util/log";
import type {
  FoliateView,
  RelocateDetail,
  RelocateReason,
} from "../engine/foliate";
import { FLASH_MS, refreshDue, setEinkScreen } from "../engine/eink";
import { pageFilter } from "../engine/layout";
import { openErrorText } from "../engine/openError";
import { listenForFootnotes } from "../engine/footnotes";
import { swipeTurned } from "../engine/taps";
import { loadSettings, saveSettings } from "../settings/settings";
import { themeNow } from "../settings/systemTheme";
import { THEMES } from "../settings/themes";
import { usePresence } from "../../ui/presence";
import { useSystemDark } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { ReaderBars, type Panel } from "./ReaderBars";
import { ReaderPanels } from "./ReaderPanels";
import { SelectionBar } from "./SelectionBar";
import { ProgressText, statusRoom } from "./ReaderStatus";
import { ReaderStage } from "./ReaderStage";
import { applySettings, themeStyle } from "./readerStyle";
import { noteMeta, noteOpened, useBookFile, useUserFonts } from "./useBookFile";
import { useSyncNotice } from "./SyncNotice";
import { useSnackbar, useSnackFor } from "../../ui/Snackbar";
import { useReaderInput } from "./useReaderInput";
import { FindBar } from "../find/FindBar";
import { useFind } from "../find/useFind";
import { useBookmarks } from "../marks/useBookmarks";
import { useSavedPlace } from "./useSavedPlace";
import { useTextSelection } from "./useTextSelection";
import { useAddOffer } from "./useAddOffer";
import "./ReaderScreen.css";
import { onSettingsSynced, touches } from "../../sync/signals";

/** Relocations the reader did not cause: re-layout and text selection. */
const NOT_USER_MOVES: readonly RelocateReason[] = ["anchor", "selection"];

export function ReaderScreen({
  entry,
  onExit,
  leaving = false,
  offerAdd = 0,
}: {
  entry: BookEntry;
  onExit: () => void;
  /** Closed already, and playing its exit. */
  leaving?: boolean;
  /** Opened from outside Readmax: offer Add to library. A new number for
   *  each arrival; 0 for none. */
  offerAdd?: number;
}) {
  const [load, setLoad] = useBookFile(entry);
  const [settings, setSettings] = useState(() => loadSettings());
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "reader.")) setSettings(loadSettings());
      }),
    [],
  );
  const themeName = themeNow(settings, useSystemDark());
  const [view, setView] = useState<FoliateView | null>(null);
  const [userFonts, setUserFonts] = useUserFonts();

  const [location, setLocation] = useState<RelocateDetail | null>(null);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const sheet = usePresence(panel);
  useEffect(() => {
    if (!view || leaving || panel) return;
    return listenForFootnotes(
      view,
      (footnote, href) => setPanel({ footnote, href }),
      jump,
    );
  }, [view, leaving, panel]);
  const { selected, defining, handleSelection, clearSelection, define } =
    useTextSelection({
      selected: () => setChrome(false),
      define: () => setPanel("define"),
    });
  const [title, setTitle] = useState(displayTitle(entry));
  const [navError, setNavError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(false);
  const turns = useRef(0);
  const lastPlace = useRef<RelocateDetail | null>(null);
  // Positions are saved only after the book has opened at its start point.
  const ready = useRef(false);
  useBackLayer(!leaving, onExit);
  const { handleTap, handleDocLoad, openInput } = useReaderInput({
    view,
    stageRef,
    settings,
    panel,
    setPanel,
    setChrome,
    leaving,
    onSelection: handleSelection,
    onBookmark: () => bookmarks.toggle(),
    onFind: () => openFind?.(),
    onError: setNavError,
  });
  const { saveError, savePlace, settlePlace } = useSavedPlace(entry.hash, view);
  const syncNotice = useSyncNotice(
    entry.hash,
    load,
    view,
    location?.fraction ?? null,
    jump,
    stay,
  );
  // One snackbar, as in the library: the sync notice and any error.
  const snack = useSnackbar();
  useSnackFor(snack, "sync", syncNotice.snack);
  useAddOffer(snack, entry.hash, offerAdd);
  const bookmarks = useBookmarks(entry, view, location, snack, setNavError);
  const find = useFind({
    view,
    location,
    open: panel === "find",
    onJump: (move) => {
      setChrome(false);
      jump(move);
    },
  });
  const openFind =
    entry.format === "cbz" ? null : () => location && setPanel("find");
  const error =
    navError ?? (saveError && `Could not save your place: ${saveError}`);
  useSnackFor(
    snack,
    "error",
    error
      ? { text: error, tone: "error", onClose: () => setNavError(null) }
      : null,
  );

  useEffect(() => {
    saveSettings(settings);
    // First: applySettings asks whether motion is on.
    setEinkScreen(settings.eink);
    if (view) applySettings(view, { ...settings, theme: themeName }, userFonts);
  }, [view, settings, themeName, userFonts]);

  function handleOpen(opened: FoliateView) {
    applySettings(opened, { ...settings, theme: themeName }, userFonts);
    setView(opened);
    openInput(opened);
    const bookTitle = noteMeta(entry, opened);
    // A book the user renamed keeps that name; the file's title is still saved.
    if (bookTitle && !entry.customTitle) setTitle(bookTitle);
  }

  function handleRelocate(detail: RelocateDetail, reason: RelocateReason) {
    setLocation(detail);
    const before = lastPlace.current;
    lastPlace.current = detail;
    // A swipe turns the page like a tap on the edge does, so hide the bars.
    if (swipeTurned(reason, before, detail)) setChrome(false);
    if (!ready.current || !view) return;
    if (reason === "anchor") settlePlace(detail);
    if (NOT_USER_MOVES.includes(reason)) return;
    // The snap after every touch lands where the page already was: no turn.
    if (before?.cfi !== detail.cfi) {
      turns.current += 1;
      if (settings.eink && refreshDue(turns.current, settings.refreshEvery)) {
        setFlash(true);
        window.setTimeout(() => setFlash(false), FLASH_MS);
      }
    }
    syncNotice.dismiss();
    savePlace(detail);
  }

  /** Staying put after another device moved: this page is the newest. */
  function stay() {
    if (lastPlace.current) savePlace(lastPlace.current);
  }

  function jump(move: Promise<unknown>) {
    setNavError(null);
    move.catch((e: unknown) => setNavError(logFailure("JUMP_FAILED", e)));
  }

  function searchGoogle(text: string) {
    clearSelection();
    setPanel({ google: text });
  }

  const theme = THEMES[themeName];
  // With the bars shown, the system bars sit next to them, not the page.
  useSystemBars(chrome ? theme.panel : theme.bg, !theme.dark, !leaving);
  const style = {
    ...themeStyle(theme),
    "--page-filter": pageFilter(settings, themeName, entry.format),
  } as CSSProperties;

  if (load.kind === "failed") {
    return (
      <div className="reader-screen reader-message" style={style}>
        <p>Could not open {displayTitle(entry)}.</p>
        <p className="reader-error">{openErrorText(load.message)}</p>
        <button className="reader-text-btn" onClick={onExit}>
          Back to library
        </button>
      </div>
    );
  }

  const fixed = !!view?.isFixedLayout;
  const close = () => setPanel(null);

  const room = statusRoom(settings, fixed);
  return (
    <div
      className={room ? "reader-screen status-room" : "reader-screen"}
      style={style}
    >
      {flash && <div className="eink-flash" aria-hidden="true" />}
      <ReaderStage
        load={load}
        stageRef={stageRef}
        onTap={handleTap}
        onOpen={handleOpen}
        onReady={() => {
          ready.current = true;
          noteOpened(entry, null);
        }}
        onRelocate={handleRelocate}
        onLoad={handleDocLoad}
        onError={(e) => {
          const message = logFailure("OPEN_FAILED", e);
          noteOpened(entry, message);
          setLoad({ kind: "failed", message });
        }}
      />

      <div
        className={chrome ? "reader-running" : "reader-running shown"}
        aria-hidden="true"
      >
        <ProgressText
          location={location}
          fixedLayout={fixed}
          settings={settings}
        />
      </div>
      {bookmarks.here && (
        <div
          className={chrome ? "reader-ribbon" : "reader-ribbon shown"}
          aria-hidden="true"
        />
      )}
      {snack.element}

      <ReaderBars
        shown={chrome}
        title={title}
        view={view}
        location={location}
        panel={panel}
        onPanel={setPanel}
        onExit={onExit}
        onJump={jump}
        onFind={openFind}
        bookmarked={bookmarks.here}
        onBookmark={bookmarks.toggle}
      />

      <FindBar find={find} raised={chrome} />
      {selected && !panel && (
        <SelectionBar
          selection={selected}
          onDefine={define}
          onGoogle={searchGoogle}
          onDone={clearSelection}
          onError={setNavError}
        />
      )}
      <ReaderPanels
        sheet={sheet}
        defining={defining}
        view={view}
        location={location}
        settings={settings}
        onSettings={setSettings}
        userFonts={userFonts}
        onFontsChange={setUserFonts}
        bookmarks={bookmarks.list}
        onRemoveBookmark={bookmarks.remove}
        find={find}
        format={entry.format}
        onClose={close}
        onJump={jump}
        onError={setNavError}
      />
    </div>
  );
}
