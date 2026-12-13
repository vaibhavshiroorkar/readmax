import { useEffect, useState } from "react";
import type { BookEntry } from "../books";
import {
  bookFiles,
  deleteBook,
  displayPath,
  setOnShelf,
  setSeries,
  setTags,
  type FileEntry,
  type Shelf,
} from "../library";
import { displayTitle } from "../query";
import { logFailure } from "../../util/log";
import { Cover } from "./Cover";
import { Sheet } from "../../ui/Sheet";
import { useNarrow } from "../../ui/useNarrow";

const SOURCES: Record<string, string> = {
  epub3: "from the book",
  calibre: "from Calibre's tags in the book",
  comicinfo: "from ComicInfo.xml",
  filename: "guessed from file names",
  folder: "guessed from the folder name",
  user: "set by you",
};

interface Props {
  book: BookEntry;
  shelves: Shelf[];
  dir: string;
  onOpen: (b: BookEntry) => void;
  onClose: () => void;
  onChanged: () => Promise<void>;
  confirmRemoval?: boolean;
  /** Closed already, and playing its exit. */
  leaving?: boolean;
}

export function BookDetails({
  book,
  shelves,
  dir,
  onOpen,
  onClose,
  onChanged,
  confirmRemoval = false,
  leaving = false,
}: Props) {
  const narrow = useNarrow();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [series, setSeriesName] = useState(book.series ?? "");
  const [index, setIndex] = useState(book.seriesIndex?.toString() ?? "");
  const [tags, setTagText] = useState(book.tags.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(confirmRemoval);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    bookFiles(book.hash)
      .then(setFiles)
      .catch((e: unknown) => setError(logFailure("BOOK_FILES_FAILED", e)));
  }, [book.hash, book.copies]);

  useEffect(() => {
    // The sheet on a phone handles Escape itself.
    if (narrow || leaving) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, narrow, leaving]);

  async function run(tag: string, action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (e) {
      setError(logFailure(tag, e));
    }
  }

  async function remove() {
    setDeleting(true);
    await run("DELETE_BOOK_FAILED", async () => {
      await deleteBook(book.hash);
      onClose();
    });
    setDeleting(false);
  }

  const n = Number.parseFloat(index);
  const seriesChanged =
    series.trim() !== (book.series ?? "") ||
    (index.trim() === "" ? null : n) !== book.seriesIndex;
  const tagList = tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const meta = [
    book.format.toUpperCase(),
    book.pageCount && `${book.pageCount} pages`,
    book.progress !== null && `${Math.round(book.progress * 100)}% read`,
  ].filter(Boolean);

  const body = (
    <>
      <div className="details-cover">
        <Cover book={book} dir={dir} />
      </div>
      <h2 className="details-title">{displayTitle(book)}</h2>
      {book.author && <p className="details-author">{book.author}</p>}
      <p className="details-meta">{meta.join(", ")}</p>
      {confirmDelete ? (
        <div>
          <p className="details-note">
            Remove this book and its reading progress from Readmax? Your files
            stay on your device.
          </p>
          <div className="details-actions">
            <button
              autoFocus
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              className="danger"
              onClick={() => void remove()}
              disabled={deleting}
            >
              {deleting ? "Removing..." : "Remove book"}
            </button>
          </div>
        </div>
      ) : (
        <div className="details-actions">
          {book.copies > 0 && (
            <button className="primary" onClick={() => onOpen(book)}>
              {book.lastOpened > 0 ? "Continue reading" : "Start reading"}
            </button>
          )}
          <button className="danger" onClick={() => setConfirmDelete(true)}>
            Remove from library
          </button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="details-section">
        <h3>Series</h3>
        <form
          className="details-series"
          onSubmit={(e) => {
            e.preventDefault();
            void run("SET_SERIES_FAILED", () =>
              setSeries(
                book.hash,
                series.trim() || null,
                index.trim() === "" || Number.isNaN(n) ? null : n,
              ),
            );
          }}
        >
          <input
            value={series}
            placeholder="None"
            aria-label="Series name"
            onChange={(e) => setSeriesName(e.target.value)}
          />
          <input
            className="details-index"
            value={index}
            inputMode="decimal"
            placeholder="No."
            aria-label="Number in series"
            onChange={(e) => setIndex(e.target.value)}
          />
          {seriesChanged && <button type="submit">Save</button>}
        </form>
        {book.seriesSource && (
          <p className="details-note">
            {SOURCES[book.seriesSource] ?? book.seriesSource}
          </p>
        )}
      </section>

      <section className="details-section">
        <h3>Shelves</h3>
        {shelves.length === 0 && (
          <p className="details-note">Make a shelf in the sidebar first.</p>
        )}
        {shelves.map((s) => (
          <label key={s.id} className="details-check">
            <input
              type="checkbox"
              checked={book.shelves.includes(s.id)}
              onChange={(e) =>
                void run("SET_SHELF_FAILED", () =>
                  setOnShelf(s.id, book.hash, e.target.checked),
                )
              }
            />
            {s.name}
          </label>
        ))}
      </section>

      <section className="details-section">
        <h3>Tags</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run("SET_TAGS_FAILED", () => setTags(book.hash, tagList));
          }}
        >
          <input
            value={tags}
            placeholder="Comma separated, like: sci-fi, to read"
            aria-label="Tags"
            onChange={(e) => setTagText(e.target.value)}
          />
          {tagList.join(",") !== book.tags.join(",") && (
            <button type="submit">Save</button>
          )}
        </form>
      </section>

      <section className="details-section">
        <h3>{files.length > 1 ? `Files (${files.length})` : "File"}</h3>
        <ul className="details-files">
          {files.map((f) => (
            <li key={f.path} className={f.missing ? "details-gone" : undefined}>
              {f.name ?? displayPath(f.path)}
              {f.missing && <span> (missing)</span>}
            </li>
          ))}
        </ul>
        {book.copies === 0 && (
          <p className="details-note">
            The file is gone. If you moved it, put it in a library folder to
            pick up where you left off.
          </p>
        )}
      </section>
    </>
  );

  // A phone gets the bottom sheet every other panel uses; a PC keeps a side
  // panel next to the grid.
  if (narrow)
    return (
      <Sheet title="Book details" tall onClose={onClose} leaving={leaving}>
        <div className="details details-in-sheet">{body}</div>
      </Sheet>
    );
  return (
    <aside
      className={leaving ? "details leaving" : "details"}
      aria-label={`Details for ${displayTitle(book)}`}
    >
      <button className="details-close" onClick={onClose}>
        Close
      </button>
      {body}
    </aside>
  );
}
