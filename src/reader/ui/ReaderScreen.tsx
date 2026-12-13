import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  getPosition,
  readBook,
  savePosition,
  setBookMeta,
  toFile,
  type BookEntry,
} from "../../library/books";
import { displayTitle } from "../../library/query";
import { logFailure } from "../../util/log";
import type {
  FoliateView,
  RelocateDetail,
  RelocateReason,
} from "../engine/foliate";
import {
  bookCss,
  OPTIONAL_ATTRIBUTES,
  rendererAttributes,
} from "../engine/layout";
import { toInitTarget, toLocator } from "../engine/locator";
import { formatAuthors, fromLanguageMap, realTitle } from "../engine/metadata";
import { FLASH_MS, refreshDue, setEinkScreen } from "../engine/eink";
import { jumpTo } from "../engine/navigate";
import { openErrorText } from "../engine/openError";
import { formatTimeLeft } from "../engine/timeLeft";
import { ReaderView } from "./ReaderView";
import { DefinitionSheet } from "./DefinitionSheet";
import { LayoutSheet, ThemeSheet } from "./ReaderSheets";
import { TextSheet } from "./TextControls";
import { TocSheet } from "./TocSheet";
import { wordToDefine } from "../text/selection";
import {
  loadSettings,
  saveSettings,
  type ReaderSettings,
} from "../settings/settings";
import { loadUserFonts, type FontFile } from "../settings/userFonts";
import {
  clientXInWindow,
  isTapForReader,
  keyAction,
  swipeTurned,
  tapAction,
  tapZone,
} from "../engine/taps";
import { THEMES } from "../settings/themes";
import { Icon, type IconName } from "../../ui/Icon";
import { reducedMotion, usePresence } from "../../ui/presence";
import { useReaderMode } from "../../ui/readerMode";
import { useSystemBars } from "../../ui/systemBars";
import { useBackLayer } from "../../ui/useBackLayer";
import "./ReaderScreen.css";

type Load =
  | { kind: "loading" }
  | { kind: "ready"; file: File; start: string | number | null }
  | { kind: "failed"; message: string };

type Panel = "toc" | "text" | "theme" | "layout" | "define" | null;

/** Relocations the reader did not cause: re-layout and text selection. */
const NOT_USER_MOVES: readonly RelocateReason[] = ["anchor", "selection"];

function applySettings(
  view: FoliateView,
  settings: ReaderSettings,
  userFonts: readonly FontFile[],
) {
  const attrs = rendererAttributes(
    settings,
    view.isFixedLayout,
    !reducedMotion(),
  );
  for (const name of OPTIONAL_ATTRIBUTES)
    if (!(name in attrs)) view.renderer.removeAttribute(name);
  for (const [name, value] of Object.entries(attrs))
    view.renderer.setAttribute(name, value);
  if (!view.isFixedLayout)
    view.renderer.setStyles?.(
      bookCss(settings, window.location.origin, userFonts),
    );
}

export function ReaderScreen({
  entry,
  onExit,
  leaving = false,
}: {
  entry: BookEntry;
  onExit: () => void;
  /** Closed already, and playing its exit. */
  leaving?: boolean;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [settings, setSettings] = useState(() => loadSettings());
  const [view, setView] = useState<FoliateView | null>(null);
  const [userFonts, setUserFonts] = useState<readonly FontFile[]>([]);

  useEffect(() => {
    let cancelled = false;
    loadUserFonts().then(
      (files) => {
        if (!cancelled) setUserFonts(files);
      },
      (error: unknown) => logFailure("FONTS load failed", error),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const [location, setLocation] = useState<RelocateDetail | null>(null);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const sheet = usePresence(panel);
  // A word selected in the book, offered by the Define bar, and the word
  // the definition sheet shows.
  const [selected, setSelected] = useState<string | null>(null);
  const [defining, setDefining] = useState<string | null>(null);
  const selectionDoc = useRef<Document | null>(null);
  const selectTimer = useRef<number | undefined>(undefined);
  const [title, setTitle] = useState(displayTitle(entry));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(false);
  const turns = useRef(0);
  const lastPlace = useRef<RelocateDetail | null>(null);
  // Positions are saved only after the book has opened at its start point.
  const ready = useRef(false);
  useBackLayer(!leaving, onExit);

  useEffect(() => {
    let cancelled = false;
    Promise.all([readBook(entry.hash), getPosition(entry.hash)])
      .then(([bytes, position]) => {
        if (cancelled) return;
        setLoad({
          kind: "ready",
          file: toFile(entry, bytes),
          start: position ? toInitTarget(position.locator) : null,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLoad({
            kind: "failed",
            message: logFailure("OPEN_FAILED", error),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [entry]);

  useEffect(() => {
    saveSettings(settings);
    // First: applySettings asks whether motion is on.
    setEinkScreen(settings.eink);
    if (view) applySettings(view, settings, userFonts);
  }, [view, settings, userFonts]);

  function handleOpen(opened: FoliateView) {
    applySettings(opened, settings, userFonts);
    setView(opened);
    const metadata = opened.book.metadata;
    const bookTitle = realTitle(
      fromLanguageMap(metadata?.title as string),
      entry.fileName,
    );
    const author =
      formatAuthors(metadata?.author as Parameters<typeof formatAuthors>[0]) ||
      null;
    if (bookTitle) setTitle(bookTitle);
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
    const locator = toLocator(detail, view.isFixedLayout);
    if (!locator) return;
    savePosition(entry.hash, locator)
      .then(() => setSaveError(null))
      .catch((e: unknown) => setSaveError(logFailure("SAVE_FAILED", e)));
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

  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape") return setPanel(null);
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
    if (!view) return;
    setChrome(false);
    turn(next ? view.next() : view.prev());
  });

  // Listeners inside book iframes are added once per document, so they call
  // through a ref that always holds the current handlers.
  const actions = useRef({
    tap: handleTap,
    key: handleKey,
    select: handleSelection,
  });
  useLayoutEffect(() => {
    actions.current = {
      tap: handleTap,
      key: handleKey,
      select: handleSelection,
    };
  });

  // Selections change many times while a finger drags the handles; read
  // the final one.
  function handleSelection(doc: Document) {
    window.clearTimeout(selectTimer.current);
    selectTimer.current = window.setTimeout(() => {
      const word = wordToDefine(doc.getSelection()?.toString() ?? "");
      selectionDoc.current = word ? doc : null;
      setSelected(word);
      // The Define bar takes the bottom bar's place.
      if (word) setChrome(false);
    }, 250);
  }

  function define() {
    if (!selected) return;
    setDefining(selected);
    selectionDoc.current?.getSelection()?.removeAllRanges();
    setSelected(null);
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
  }

  const theme = THEMES[settings.theme];
  // With the bars shown, the system bars sit next to them, not the page.
  useSystemBars(chrome ? theme.panel : theme.bg, !theme.dark, !leaving);
  const sheetBg = theme.dark ? theme.panel : theme.bg;
  const style = {
    "--reader-bg": theme.bg,
    "--reader-fg": theme.fg,
    "--reader-panel": theme.panel,
    "--reader-border": theme.border,
    "--reader-link": theme.link,
    "--sheet-bg": sheetBg,
    "--sheet-ink": theme.fg,
    "--sheet-ink-2": `color-mix(in srgb, ${theme.fg}, ${theme.bg} 40%)`,
    "--sheet-line": theme.border,
    "--sheet-fill": theme.dark
      ? `color-mix(in srgb, ${theme.fg} 12%, ${sheetBg})`
      : theme.panel,
    colorScheme: theme.dark ? "dark" : "light",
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

  const toc = view?.book.toc ?? [];
  const fixed = !!view?.isFixedLayout;
  const close = () => setPanel(null);
  const tools: [Exclude<Panel, null>, IconName, string][] = fixed
    ? [
        ["toc", "toc", "Contents"],
        ["theme", "theme", "Theme"],
        ["layout", "fit", "Page fit"],
      ]
    : [
        ["toc", "toc", "Contents"],
        ["text", "text", "Text"],
        ["theme", "theme", "Theme"],
        ["layout", "layout", "Layout"],
      ];
  const error =
    navError ?? (saveError && `Could not save your place: ${saveError}`);

  return (
    <div className="reader-screen" style={style}>
      {flash && <div className="eink-flash" aria-hidden="true" />}
      <div
        className="reader-stage"
        ref={stageRef}
        onClick={(e) => isTapForReader(e.nativeEvent) && handleTap(e.clientX)}
      >
        {load.kind === "ready" ? (
          <ReaderView
            book={load.file}
            initialLocation={load.start}
            onOpen={handleOpen}
            onReady={() => (ready.current = true)}
            onRelocate={handleRelocate}
            onLoad={handleDocLoad}
            onError={(e) =>
              setLoad({ kind: "failed", message: logFailure("OPEN_FAILED", e) })
            }
          />
        ) : (
          <p className="reader-message">Opening...</p>
        )}
      </div>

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
      {error && (
        <p className="reader-toast" role="alert">
          {error}
        </p>
      )}

      {/* The bars stay mounted, so they slide out as well as in. */}
      <header
        className={
          chrome
            ? "reader-bar reader-bar-top"
            : "reader-bar reader-bar-top hidden"
        }
        inert={!chrome}
      >
        <button
          className="reader-icon-btn"
          aria-label="Back to library"
          onClick={onExit}
        >
          <Icon name="back" size={24} />
        </button>
        <div className="reader-title">
          <h1 title={title}>{title}</h1>
          {location?.tocItem?.label && <p>{location.tocItem.label.trim()}</p>}
        </div>
      </header>
      <footer
        className={
          chrome
            ? "reader-bar reader-bar-bottom"
            : "reader-bar reader-bar-bottom hidden"
        }
        inert={!chrome}
      >
        {view && location && (
          <Scrubber view={view} location={location} onJump={jump} />
        )}
        <nav className="reader-tools" aria-label="Reader tools">
          {tools.map(([name, icon, label]) => (
            <button
              key={name}
              className="reader-tool"
              aria-pressed={panel === name}
              onClick={() => setPanel(name)}
            >
              <Icon name={icon} size={24} />
              {label}
            </button>
          ))}
        </nav>
      </footer>

      {selected && !panel && (
        <button className="define-bar" onClick={define}>
          Define <b>{selected}</b>
        </button>
      )}
      {sheet.shown === "define" && defining && (
        <DefinitionSheet
          word={defining}
          leaving={sheet.leaving}
          onClose={close}
        />
      )}
      {sheet.shown === "toc" && (
        <TocSheet
          leaving={sheet.leaving}
          toc={toc}
          currentHref={location?.tocItem?.href}
          onClose={close}
          onSelect={(href) => {
            close();
            if (view) jump(jumpTo(view, href));
          }}
        />
      )}
      {sheet.shown === "text" && (
        <TextSheet
          settings={settings}
          onChange={setSettings}
          userFonts={userFonts}
          onFontsChange={setUserFonts}
          onClose={close}
          leaving={sheet.leaving}
        />
      )}
      {sheet.shown === "theme" && (
        <ThemeSheet
          leaving={sheet.leaving}
          settings={settings}
          onChange={setSettings}
          onClose={close}
        />
      )}
      {sheet.shown === "layout" && (
        <LayoutSheet
          leaving={sheet.leaving}
          settings={settings}
          fixedLayout={fixed}
          onChange={setSettings}
          onClose={close}
        />
      )}
    </div>
  );
}

/** Drag to move through the book. The jump happens on release, so dragging
 *  does not load every chapter on the way. */
function Scrubber({
  view,
  location,
  onJump,
}: {
  view: FoliateView;
  location: RelocateDetail;
  onJump: (move: Promise<unknown>) => void;
}) {
  const fixed = view.isFixedLayout && location.section;
  const max = fixed ? location.section!.total - 1 : 1000;
  const at = fixed
    ? location.section!.current
    : Math.round((location.fraction ?? 0) * 1000);
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? at;
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    onJump(fixed ? view.goTo(draft) : view.goToFraction(draft / 1000));
  };
  return (
    <div className="scrubber">
      <span>
        {fixed ? `${value + 1} / ${max + 1}` : `${Math.round(value / 10)}%`}
      </span>
      <input
        className="slider"
        type="range"
        min={0}
        max={max}
        value={value}
        aria-label="Position in the book"
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  );
}

/** The line under the page while the bars are hidden. Settings pick what
 *  it shows; the empty chapter span keeps the rest pushed to the right. */
function ProgressText({
  location,
  fixedLayout,
  settings: s,
}: {
  location: RelocateDetail | null;
  fixedLayout: boolean;
  settings: ReaderSettings;
}) {
  const clock = useClock(s.statusClock);
  if (!location) return <span />;
  if (fixedLayout && location.section) {
    const { current, total } = location.section;
    return (
      <>
        <span className="reader-chapter">{clock}</span>
        {s.statusProgress && (
          <span>
            Page {current + 1} of {total}
          </span>
        )}
      </>
    );
  }
  const percent = Math.round((location.fraction ?? 0) * 100);
  const left = s.statusTimeLeft && formatTimeLeft(location.time?.section);
  return (
    <>
      <span className="reader-chapter">
        {s.statusChapter ? (location.tocItem?.label ?? "") : ""}
      </span>
      {clock && <span>{clock}</span>}
      {left && <span className="reader-left">{left} in chapter</span>}
      {s.statusProgress && <span>{percent}%</span>}
    </>
  );
}

/** The time as the system formats it, updated each minute, or null. */
function useClock(on: boolean): string | null {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    setNow(new Date());
    // Wake at the next minute, then every minute.
    let timer = window.setTimeout(
      function tick() {
        setNow(new Date());
        timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
      },
      60_000 - (Date.now() % 60_000),
    );
    return () => window.clearTimeout(timer);
  }, [on]);
  return on
    ? now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : null;
}
