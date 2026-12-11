// Start screen until the library arrives in M3: open a file, or reopen a recent one.
import { useEffect, useState } from "react";
import { pickBook, recentBooks, type BookEntry } from "../library/books";
import { UpdateBanner } from "../update/UpdateBanner";
import { useUpdate } from "../update/useUpdate";
import { logFailure } from "../util/log";
import "./HomeScreen.css";

interface HomeScreenProps {
  onOpen: (entry: BookEntry) => void;
  /** Shown only in builds that include the benchmarks. */
  onBench?: () => void;
}

export function HomeScreen({ onOpen, onBench }: HomeScreenProps) {
  const [recent, setRecent] = useState<BookEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const update = useUpdate();

  useEffect(() => {
    recentBooks()
      .then(setRecent)
      .catch((e: unknown) => setError(logFailure("RECENT_FAILED", e)));
  }, []);

  async function openFromDialog() {
    try {
      setError(null);
      const entry = await pickBook();
      if (entry) onOpen(entry);
    } catch (e) {
      setError(logFailure("PICK_FAILED", e));
    }
  }

  return (
    <main className="home">
      <UpdateBanner state={update.state} onInstall={update.install} />
      <header className="home-header">
        <h1>ReadMax</h1>
        <button className="home-open" onClick={openFromDialog}>
          Open a book
        </button>
      </header>
      <p className="hint">EPUB, PDF and CBZ.</p>
      {error && <p className="home-error">{error}</p>}

      {recent && recent.length > 0 && (
        <section aria-label="Recent books">
          <h2>Recent</h2>
          <ul className="home-recent">
            {recent.map((book) => (
              <li key={book.hash}>
                <button onClick={() => onOpen(book)}>
                  <span className="home-title">
                    {book.title ?? book.fileName}
                  </span>
                  <span className="home-author">
                    {book.author ?? book.fileName}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent?.length === 0 && (
        <p className="hint">Books you open show up here.</p>
      )}

      {update.version && (
        <p className="home-version">Version {update.version}</p>
      )}

      {onBench && (
        <button className="dev-link" onClick={onBench}>
          Benchmarks (dev)
        </button>
      )}
    </main>
  );
}
