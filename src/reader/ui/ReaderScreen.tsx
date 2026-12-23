// The reading screen: the book, its bars and sheets, taps, keys and the
// saved place.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { setBookMeta, type BookEntry } from "../../library/books";
import { displayTitle } from "../../library/query";
import { logFailure } from "../../util/log";
import type {
  FoliateView,
  RelocateDetail,
  RelocateReason,
} from "../engine/foliate";
import { formatAuthors, fromLanguageMap, realTitle } from "../engine/metadata";
import { FLASH_MS, refreshDue, setEinkScreen } from "../engine/eink";
import { openErrorText } from "../engine/openError";
import { listenForFootnotes } from "../engine/footnotes";
import { fxlSwipe, type SwipeTurn } from "../engine/fxlSwipe";
import {
  clientXInWindow,
  isTapForReader,
  keyAction,
  swipeTurned,
  tapAction,
  tapZone,
} from "../engine/taps";
import { loadSettings, saveSettings } from "../settings/settings";
import { themeNow } from "../settings/systemTheme";
import { THEMES } from "../settings/themes";
import { textToSearch, wordToDefine } from "../text/selection";
import { reducedMotion, usePresence } from "../../ui/presence";
import { useReaderMode } from "../../ui/readerMode";
import { useSystemDark } from "../../ui/look";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import { ReaderBars, type Panel } from "./ReaderBars";
import { ReaderPanels } from "./ReaderPanels";
import { SelectionBar, type BookSelection } from "./SelectionBar";
import { ProgressText, statusRoom } from "./ReaderStatus";
import { ReaderStage } from "./ReaderStage";
import { applySettings, themeStyle } from "./readerStyle";
import { noteOpened, useBookFile, useUserFonts } from "./useBookFile";
import { useSyncNotice } from "./SyncNotice";
import { useSnackbar, useSnackFor } from "../../ui/Snackbar";
import { useSavedPlace } from "./useSavedPlace";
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
  // Text selected in the book, offered by the selection bar, and the word
  // the definition sheet shows.
  const [selected, setSelected] = useState<BookSelection | null>(null);
  const [defining, setDefining] = useState<string | null>(null);
  const selectionDoc = useRef<Document | null>(null);
  const selectTimer = useRef<number | undefined>(undefined);
  const [title, setTitle] = useState(displayTitle(entry));
  const [navError, setNavError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(false);
  const turns = useRef(0);
  const lastPlace = useRef<RelocateDetail | null>(null);
  // PDF and comic pages: foliate's fixed-layout view has no swipe of its own.
  const swipe = useRef<ReturnType<typeof fxlSwipe> | null>(null);
  useEffect(() => () => swipe.current?.destroy(), []);
  // Positions are saved only after the book has opened at its start point.
  const ready = useRef(false);
  useBackLayer(!leaving, onExit);
  const { saveError, savePlace } = useSavedPlace(entry.hash, view);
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
    swipe.current?.destroy();
    swipe.current = opened.isFixedLayout
      ? fxlSwipe(opened.renderer, {
          animated: () => actions.current.animated(),
          turn: (side) => actions.current.swipe(side),
          onError: (e) => setNavError(logFailure("TURN_FAILED", e)),
        })
      : null;
    const metadata = opened.book.metadata;
    const bookTitle = realTitle(
      fromLanguageMap(metadata?.title as string),
      entry.fileName,
    );
    const author =
      formatAuthors(metadata?.author as Parameters<typeof formatAuthors>[0]) ||
      null;
    // A book the user renamed keeps that name; the file's title is still saved.
    if (bookTitle && !entry.customTitle) setTitle(bookTitle);
    if (bookTitle !== entry.title || author !== entry.author)
      setBookMeta(entry.hash, bookTitle, author).catch((e: unknown) =>
        logFailure("META_FAILED", e),
      );
  }

  function handleRelocate(detail: RelocateDetail, reason: RelocateReason) {
    setLocation(detail);
    const before = lastPlace.current;
    lastPlace.current = detail;
    // A swipe turns the page like a tap on the edge does, so hide the bars.
    if (swipeTurned(reason, before, detail)) setChrome(false);
    if (!ready.current || !view || NOT_USER_MOVES.includes(reason)) return;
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

  function handleTap(clientX: number) {
    if (panel) return setPanel(null);
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !view) return;
    const action = tapAction(
      tapZone(clientX - rect.left, rect.width),
      settings.tapZones,
    );
    if (action === "bars") return setChrome((shown) => !shown);
    setChrome(false);
    if (action === "left") turn(view.goLeft());
    else if (action === "right") turn(view.goRight());
    else turn(view.next());
  }

  /** A swipe on a PDF or comic page, which slides like a text page. */
  function handleSwipe(side: SwipeTurn): Promise<void> {
    if (!view) return Promise.resolve();
    setChrome(false);
    return side === "left" ? view.goLeft() : view.goRight();
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape") return setPanel(null);
    if (panel) return;
    const target = event.target as Element | null;
    if (target?.closest?.("button, input, select, textarea")) return;
    const action = keyAction(event);
    if (!action || !view) return;
    event.preventDefault();
    setChrome(false);
    if (action === "left") turn(view.goLeft());
    else if (action === "right") turn(view.goRight());
    else if (action === "next") turn(view.next());
    else turn(view.prev());
  }

  function turn(move: Promise<void>) {
    move.catch((e: unknown) => setNavError(logFailure("TURN_FAILED", e)));
  }

  function jump(move: Promise<unknown>) {
    setNavError(null);
    move.catch((e: unknown) => setNavError(logFailure("JUMP_FAILED", e)));
  }

  // Volume down reads on, volume up goes back, in the book's own direction.
  useReaderMode(!leaving, settings, (next) => {
    if (!view || panel) return;
    setChrome(false);
    turn(next ? view.next() : view.prev());
  });

  // Listeners inside book iframes are added once per document, so they call
  // through a ref that always holds the current handlers.
  const animated = () => settings.animate && !reducedMotion();
  const actions = useRef({
    tap: handleTap,
    key: handleKey,
    select: handleSelection,
    swipe: handleSwipe,
    animated,
  });
  useLayoutEffect(() => {
    actions.current = {
      tap: handleTap,
      key: handleKey,
      select: handleSelection,
      swipe: handleSwipe,
      animated,
    };
  });

  // Selections change many times while a finger drags the handles; read
  // the final one.
  function handleSelection(doc: Document) {
    window.clearTimeout(selectTimer.current);
    selectTimer.current = window.setTimeout(() => {
      const raw = doc.getSelection()?.toString() ?? "";
      const text = textToSearch(raw);
      selectionDoc.current = text ? doc : null;
      setSelected(text ? { text, word: wordToDefine(raw) } : null);
      // The selection bar takes the bottom bar's place.
      if (text) setChrome(false);
    }, 250);
  }

  function clearSelection() {
    selectionDoc.current?.getSelection()?.removeAllRanges();
    setSelected(null);
  }

  function define(word: string) {
    setDefining(word);
    clearSelection();
    setPanel("define");
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => actions.current.key(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function handleDocLoad(doc: Document) {
    doc.addEventListener("click", (e) => {
      const frame = doc.defaultView?.frameElement;
      if (frame && isTapForReader(e))
        actions.current.tap(clientXInWindow(e, frame));
    });
    doc.addEventListener("keydown", (e) => actions.current.key(e));
    doc.addEventListener("selectionchange", () => actions.current.select(doc));
    swipe.current?.listen(doc);
  }

  const theme = THEMES[themeName];
  // With the bars shown, the system bars sit next to them, not the page.
  useSystemBars(chrome ? theme.panel : theme.bg, !theme.dark, !leaving);
  const style = themeStyle(theme);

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
      />

      {selected && !panel && (
        <SelectionBar
          selection={selected}
          onDefine={define}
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
        onClose={close}
        onJump={jump}
      />
    </div>
  );
}
