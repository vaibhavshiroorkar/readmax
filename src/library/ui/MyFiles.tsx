import { useEffect, useState } from "react";
import type { BookEntry } from "../books";
import {
  displayPath,
  libraryFiles,
  type Folder,
  type LibraryFile,
} from "../library";
import { displayTitle } from "../query";
import { Icon } from "../../ui/Icon";
import { logFailure } from "../../util/log";

export function MyFiles({
  books,
  folders,
  search,
  onOpen,
  onDetails,
}: {
  books: BookEntry[];
  folders: Folder[];
  search: string;
  onOpen: (book: BookEntry) => void;
  onDetails: (book: BookEntry) => void;
}) {
  const [files, setFiles] = useState<LibraryFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    libraryFiles().then(
      (next) => {
        if (!alive) return;
        setFiles(next);
        setError(null);
      },
      (cause: unknown) => {
        if (alive) setError(logFailure("LIBRARY_FILES_FAILED", cause));
      },
    );
    return () => {
      alive = false;
    };
  }, [books]);

  const byHash = new Map(books.map((book) => [book.hash, book]));
  const byFolder = new Map<number | null, React.ReactNode[]>();
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  for (const file of files ?? []) {
    const book = byHash.get(file.hash);
    if (!book) continue;
    const path = displayPath(file.path);
    const name = file.name ?? path.split(/[\\/]/).pop() ?? book.fileName;
    const haystack = [name, path, displayTitle(book)].join(" ").toLowerCase();
    if (!words.every((word) => haystack.includes(word))) continue;
    const entries = byFolder.get(file.folderId) ?? [];
    entries.push(
      <li key={file.path}>
        <button
          className="file-row"
          onClick={() => (file.missing ? onDetails(book) : onOpen(book))}
        >
          <Icon name={file.missing ? "missing" : "file"} />
          <span className="file-label">
            <span>{name}</span>
            {(path !== name || file.missing) && (
              <small>
                {[path !== name && path, file.missing && "Missing"]
                  .filter(Boolean)
                  .join(" / ")}
              </small>
            )}
          </span>
        </button>
      </li>,
    );
    byFolder.set(file.folderId, entries);
  }

  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!files)
    return (
      <p className="hint" role="status">
        Loading files...
      </p>
    );
  if (byFolder.size === 0)
    return (
      <p className="hint">
        {search ? "No matching files." : "No files added yet."}
      </p>
    );

  return (
    <div className="my-files">
      {[...byFolder].map(([id, entries]) => {
        const folder = folders.find((entry) => entry.id === id);
        const label = folder ? displayPath(folder.path) : "Added individually";
        return (
          <section
            className="shelf-section"
            key={id ?? "individual"}
            aria-label={label}
          >
            <h2>{label}</h2>
            <ul className="file-list">{entries}</ul>
          </section>
        );
      })}
    </div>
  );
}
