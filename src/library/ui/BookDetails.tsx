import { useEffect, useRef, useState } from "react";
import type { BookEntry, ReadMark } from "../books";
import {
  bookFiles,
  deleteBook,
  displayPath,
  renameBook,
  resetCustomCover,
  saveCover,
  setFavourite,
  setReadMark,
  setSeries,
  setTags,
  type CoverDirs,
  type FileEntry,
} from "../library";
import { FILE_FATE } from "../fileFate";
import { displayTitle } from "../query";
import { MARKS, progressStatus, STATUS_LABELS } from "../status";
import { can } from "../../platform/abilities";
import { logFailure } from "../../util/log";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { Cover } from "./Cover";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import { useNarrow } from "../../ui/useNarrow";

interface Props {
  book: BookEntry;
  dir: CoverDirs;
  onClose: () => void;
  onChanged: () => Promise<void>;
  /** Closed already, and playing its exit. */
  leaving?: boolean;
}

const MARK_CHOICES: [ReadMark | null, string][] = [
  [null, "Automatic"],
  ...MARKS.map((m): [ReadMark, string] => [m, STATUS_LABELS[m]]),
];

/** What the chosen status means, under the buttons. */
function statusNote(book: BookEntry): string {
  switch (book.readMark) {
    case null:
      return `${STATUS_LABELS[progressStatus(book)]}, from your progress.`;
    case "toRead":
      return "Opening the book clears this mark.";
    case "finished":
      return "Stays Finished until you change it, even if you read it again.";
  }
}

export function BookDetails({
  book,
  dir,
  onClose,
  onChanged,
  leaving = false,
}: Props) {
  const narrow = useNarrow();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [series, setSeriesName] = useState(book.series ?? "");
  const [index, setIndex] = useState(book.seriesIndex?.toString() ?? "");
  const [tags, setTagText] = useState(book.tags.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [changingCover, setChangingCover] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const coverPicker = useRef<HTMLInputElement>(null);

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
      return true;
    } catch (e) {
      setError(logFailure(tag, e));
      return false;
    }
  }

  async function remove() {
    setDeleting(true);
    await run("DELETE_BOOK_FAILED", async () => {
      await deleteBook(book.hash);
      bookSyncSoon();
      onClose();
    });
    setDeleting(false);
  }

  async function changeCover(file: File | null) {
    setChangingCover(true);
    await run("CUSTOM_COVER_FAILED", async () => {
      if (file) await saveCover(book.hash, file, true);
      else await resetCustomCover(book.hash);
    });
    setChangingCover(false);
  }

  async function rename(title: string | null) {
    if (await run("RENAME_BOOK_FAILED", () => renameBook(book.hash, title)))
      setRenaming(false);
  }

  function startRename() {
    setNewTitle(displayTitle(book));
    setRenaming(true);
  }

  const ownTitle = displayTitle({ ...book, customTitle: null });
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
      {renaming ? (
        <form
          className="details-rename"
          onSubmit={(e) => {
            e.preventDefault();
            void rename(newTitle);
          }}
        >
          <input
            autoFocus
            value={newTitle}
            aria-label="Title"
            placeholder={ownTitle}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              // Escape leaves the rename, not the panel.
              if (e.key !== "Escape") return;
              e.stopPropagation();
              setRenaming(false);
            }}
          />
          <div className="details-actions">
            <button type="button" onClick={() => setRenaming(false)}>
              Cancel
            </button>
            <button type="submit">Save</button>
          </div>
          {book.customTitle !== null && (
            <button
              type="button"
              className="details-link"
              onClick={() => void rename(null)}
            >
              Use the book's own title: {ownTitle}
            </button>
          )}
        </form>
      ) : (
        <div className="details-head">
          <h2 className="details-title">{displayTitle(book)}</h2>
          <button
            className="icon-btn fav-btn"
            aria-label="Favourite"
            title={
              book.favourite ? "Remove from favourites" : "Add to favourites"
            }
            aria-pressed={book.favourite}
            onClick={() =>
              void run("SET_FAVOURITE_FAILED", () =>
                setFavourite([book.hash], !book.favourite),
              )
            }
          >
            <Icon name="heart" size={24} />
          </button>
        </div>
      )}
      {book.author && <p className="details-author">{book.author}</p>}
      <p className="details-meta">{meta.join(", ")}</p>
      {confirmDelete ? (
        <div>
          <p className="details-note">
            Remove this book and its reading progress from Readmax? {FILE_FATE}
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
          {!renaming && <button onClick={startRename}>Rename</button>}
          <input
            ref={coverPicker}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void changeCover(file);
            }}
          />
          <button
            onClick={() => coverPicker.current?.click()}
            disabled={changingCover}
          >
            {changingCover ? "Saving cover..." : "Change cover"}
          </button>
          {book.customCoverVersion !== null && (
            <button
              onClick={() => void changeCover(null)}
              disabled={changingCover}
            >
              Reset cover
            </button>
          )}
          <button
            className="danger"
            onClick={() => setConfirmDelete(true)}
            disabled={changingCover}
          >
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
        <h3>Status</h3>
        <div className="seg" role="group" aria-label="Status">
          {MARK_CHOICES.map(([mark, label]) => (
            <button
              key={label}
              aria-pressed={book.readMark === mark}
              onClick={() =>
                void run("SET_READ_MARK_FAILED", () =>
                  setReadMark([book.hash], mark),
                )
              }
            >
              {label}
            </button>
          ))}
        </div>
        <p className="details-note">{statusNote(book)}</p>
      </section>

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
            placeholder="Separate tags with commas"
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
            {can.folders
              ? "The file is gone. If you moved it, put it in a library folder to pick up where you left off."
              : "This browser no longer has the file. Add it again to pick up where you left off."}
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
