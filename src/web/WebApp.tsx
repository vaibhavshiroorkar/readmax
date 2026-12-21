// The web version's whole app: open a book file, read it with the same
// reader as the app, and come back to the books kept in this browser.
import { useEffect, useRef, useState } from "react";
import type { BookEntry } from "../library/books";
import { BOOK_FORMATS, FORMAT_NAMES } from "../library/formats";
import { displayTitle } from "../library/query";
import { ReaderScreen } from "../reader/ui/ReaderScreen";
import { usePresence } from "../ui/presence";
import { logFailure } from "../util/log";
import { web } from "./instance";
import { dismissNotice, noticeDismissed, RELEASES_URL } from "./notice";
import "../App.css";
import "./web.css";

/** The book open at a reload opens again. */
const OPEN_KEY = "readmax.web.open";

function AppNotice() {
  const [shown, setShown] = useState(() => !noticeDismissed(localStorage));
  if (!shown) return null;
  return (
    <aside className="web-notice" role="note">
      <p>
        This is Readmax in your browser: it opens one book at a time. The full
        app for Windows and Android adds your library, sync between devices and
        online catalogs.{" "}
        <a href={RELEASES_URL} target="_blank" rel="noreferrer">
          Download Readmax
        </a>
      </p>
      <button
        aria-label="Dismiss"
        onClick={() => {
          dismissNotice(localStorage);
          setShown(false);
        }}
      >
        Dismiss
      </button>
    </aside>
  );
}

function percent(entry: BookEntry): string {
  return entry.progress === null
    ? "Not started"
    : `${Math.round(entry.progress * 100)}% read`;
}

export default function WebApp() {
  const [books, setBooks] = useState(() => web.recent());
  const [reading, setReading] = useState<BookEntry | null>(() => {
    const hash = localStorage.getItem(OPEN_KEY);
    return web.recent().find((b) => b.hash === hash) ?? null;
  });
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const reader = usePresence(reading);

  useEffect(() => {
    document.documentElement.classList.toggle("reading", reading !== null);
    if (reading) localStorage.setItem(OPEN_KEY, reading.hash);
    else localStorage.removeItem(OPEN_KEY);
  }, [reading]);

  async function open(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setReading(await web.addFile(file));
      setBooks(web.recent());
    } catch (e) {
      setError(logFailure("WEB_OPEN_FAILED", e));
    }
  }

  async function forget(hash: string) {
    try {
      await web.remove(hash);
      setBooks(web.recent());
    } catch (e) {
      setError(logFailure("WEB_REMOVE_FAILED", e));
    }
  }

  return (
    <>
      <main
        className="web-home"
        inert={reading !== null}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void open(e.dataTransfer.files[0]);
        }}
      >
        <h1>Readmax</h1>
        <AppNotice />
        <button className="web-open" onClick={() => input.current?.click()}>
          Open a book
        </button>
        <input
          ref={input}
          type="file"
          accept={BOOK_FORMATS.map((f) => `.${f}`).join(",")}
          hidden
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <p className="hint">
          {FORMAT_NAMES}. Or drop a file here. Your book stays in this browser:
          nothing is uploaded.
        </p>
        {error && (
          <p className="web-error" role="alert">
            {error}
          </p>
        )}
        {books.length > 0 && (
          <section>
            <h2>Kept in this browser</h2>
            <ul className="web-books">
              {books.map((b) => (
                <li key={b.hash}>
                  <button className="web-book" onClick={() => setReading(b)}>
                    <span>{displayTitle(b)}</span>
                    <small>{percent(b)}</small>
                  </button>
                  <button
                    className="web-forget"
                    aria-label={`Remove ${displayTitle(b)}`}
                    onClick={() => void forget(b.hash)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      {reader.shown && (
        <div className={reader.leaving ? "app-reader leaving" : "app-reader"}>
          <ReaderScreen
            key={reader.shown.hash}
            entry={reader.shown}
            leaving={reader.leaving}
            onExit={() => {
              setReading(null);
              // Its progress changed while it was open.
              setBooks(web.recent());
            }}
          />
        </div>
      )}
    </>
  );
}
