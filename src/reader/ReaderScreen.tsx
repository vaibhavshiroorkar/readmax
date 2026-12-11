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
} from "../library/books";
import { logFailure } from "../util/log";
import type { FoliateView, RelocateDetail, RelocateReason } from "./foliate";
import { bookCss, rendererAttributes } from "./layout";
import { toInitTarget, toLocator } from "./locator";
import { formatAuthors, fromLanguageMap } from "./metadata";
import { jumpTo } from "./navigate";
import { ReaderView } from "./ReaderView";
import { loadSettings, saveSettings, type ReaderSettings } from "./settings";
import { SettingsPanel } from "./SettingsPanel";
import { clientXInWindow, isTapForReader, keyAction, tapZone } from "./taps";
import { THEMES } from "./themes";
import { TocPanel } from "./TocPanel";
import "./ReaderScreen.css";

type Load =
  | { kind: "loading" }
  | { kind: "ready"; file: File; start: string | number | null }
  | { kind: "failed"; message: string };

type Panel = "toc" | "settings" | null;

/** Relocations the reader did not cause: re-layout and text selection. */
const NOT_USER_MOVES: readonly RelocateReason[] = ["anchor", "selection"];

function applySettings(view: FoliateView, settings: ReaderSettings) {
  const attrs = rendererAttributes(settings, view.isFixedLayout);
  for (const [name, value] of Object.entries(attrs))
    view.renderer.setAttribute(name, value);
  if (!view.isFixedLayout)
    view.renderer.setStyles?.(bookCss(settings, window.location.origin));
}

export function ReaderScreen({
  entry,
  onExit,
}: {
  entry: BookEntry;
  onExit: () => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [settings, setSettings] = useState(() => loadSettings());
  const [view, setView] = useState<FoliateView | null>(null);
  const [location, setLocation] = useState<RelocateDetail | null>(null);
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [title, setTitle] = useState(entry.title ?? entry.fileName);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Positions are saved only after the book has opened at its start point.
  const ready = useRef(false);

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
    if (view) applySettings(view, settings);
  }, [view, settings]);

  function handleOpen(opened: FoliateView) {
    applySettings(opened, settings);
    setView(opened);
    const metadata = opened.book.metadata;
    const bookTitle = fromLanguageMap(metadata?.title as string) || null;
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
    if (!ready.current || !view || NOT_USER_MOVES.includes(reason)) return;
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
    const zone = tapZone(clientX - rect.left, rect.width);
    if (zone === "left") void view.goLeft();
    else if (zone === "right") void view.goRight();
    else setChrome((shown) => !shown);
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape") return setPanel(null);
    const target = event.target as Element | null;
    if (target?.closest?.("button, input, select, textarea")) return;
    const action = keyAction(event);
    if (!action || !view) return;
    event.preventDefault();
    if (action === "left") void view.goLeft();
    else if (action === "right") void view.goRight();
    else if (action === "next") void view.next();
    else void view.prev();
  }

  // Listeners inside book iframes are added once per document, so they call
  // through a ref that always holds the current handlers.
  const actions = useRef({ tap: handleTap, key: handleKey });
  useLayoutEffect(() => {
    actions.current = { tap: handleTap, key: handleKey };
  });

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
  }

  const theme = THEMES[settings.theme];
  const style = {
    "--reader-bg": theme.bg,
    "--reader-fg": theme.fg,
    "--reader-panel": theme.panel,
    "--reader-border": theme.border,
    "--reader-link": theme.link,
  } as CSSProperties;

  if (load.kind === "failed") {
    return (
      <div className="reader-screen reader-message" style={style}>
        <p>Could not open {entry.fileName}.</p>
        <p className="reader-error">{load.message}</p>
        <button onClick={onExit}>Back to library</button>
      </div>
    );
  }

  const toc = view?.book.toc ?? [];
  return (
    <div className="reader-screen" data-theme={settings.theme} style={style}>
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

      {chrome && (
        <header className="reader-bar reader-bar-top">
          <button onClick={onExit}>Back</button>
          <h1 title={title}>{title}</h1>
          <button
            aria-pressed={panel === "toc"}
            disabled={toc.length === 0}
            onClick={() => setPanel(panel === "toc" ? null : "toc")}
          >
            Contents
          </button>
          <button
            aria-pressed={panel === "settings"}
            onClick={() => setPanel(panel === "settings" ? null : "settings")}
          >
            Aa
          </button>
        </header>
      )}
      {chrome && (
        <footer className="reader-bar reader-bar-bottom">
          <ProgressText
            location={location}
            fixedLayout={!!view?.isFixedLayout}
          />
          {navError && <span className="reader-error">{navError}</span>}
          {saveError && (
            <span className="reader-error">
              Could not save your place: {saveError}
            </span>
          )}
        </footer>
      )}

      {panel === "toc" && (
        <TocPanel
          toc={toc}
          currentHref={location?.tocItem?.href}
          onSelect={(href) => {
            setPanel(null);
            if (!view) return;
            setNavError(null);
            jumpTo(view, href).catch((e: unknown) =>
              setNavError(logFailure("TOC_JUMP_FAILED", e)),
            );
          }}
        />
      )}
      {panel === "settings" && (
        <SettingsPanel
          settings={settings}
          fixedLayout={!!view?.isFixedLayout}
          onChange={setSettings}
        />
      )}
    </div>
  );
}

function ProgressText({
  location,
  fixedLayout,
}: {
  location: RelocateDetail | null;
  fixedLayout: boolean;
}) {
  if (!location) return <span />;
  if (fixedLayout && location.section) {
    const { current, total } = location.section;
    return (
      <span>
        Page {current + 1} of {total}
      </span>
    );
  }
  const percent = Math.round((location.fraction ?? 0) * 100);
  return (
    <>
      <span className="reader-chapter">{location.tocItem?.label ?? ""}</span>
      <span>{percent}%</span>
    </>
  );
}
