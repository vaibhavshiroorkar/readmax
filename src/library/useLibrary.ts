// Library state for the screen: books, shelves, folders, scan progress. Reloads
// when a scan finishes, and renders missing PDF covers in the background.
import { useCallback, useEffect, useRef, useState } from "react";
import type { BookEntry } from "./books";
import {
  coversDir,
  libraryBooks,
  libraryFolders,
  listShelves,
  onScanned,
  onScanProgress,
  scanError,
  type CoverDirs,
  type Folder,
  type ImportReport,
  type ScanProgress,
  type Shelf,
} from "./library";
import { renderCovers } from "./renderCovers";
import { logFailure } from "../util/log";
import { onLibraryChanged } from "../sync/books/bookSync";
import { onSettingsSynced, touches } from "../sync/signals";

export interface LibraryState {
  books: BookEntry[] | null;
  shelves: Shelf[];
  folders: Folder[];
  coverDir: CoverDirs;
  /** The folder being scanned right now, if any. */
  progress: ScanProgress | null;
  /** The last finished scan, with what it found. */
  lastReport: ImportReport | null;
  error: string | null;
  reload: () => Promise<void>;
}

function load(): Promise<[BookEntry[], Shelf[], Folder[]]> {
  return Promise.all([libraryBooks(), listShelves(), libraryFolders()]);
}

export function useLibrary(): LibraryState {
  const [books, setBooks] = useState<BookEntry[] | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [coverDir, setCoverDir] = useState<CoverDirs>({
    cached: "",
    custom: "",
  });
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [lastReport, setLastReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanFailure, setScanFailure] = useState<string | null>(null);
  const latest = useRef<BookEntry[]>([]);
  const coverPassRunning = useRef(false);
  const coverPassRequested = useRef(false);

  // Loading returns data; applying it sets state. Kept apart so the effect
  // below only sets state from promise callbacks.
  const apply = useCallback(([b, s, f]: [BookEntry[], Shelf[], Folder[]]) => {
    latest.current = b;
    setBooks(b);
    setShelves(s);
    setFolders(f);
  }, []);
  const fail = useCallback(
    (e: unknown) => setError(logFailure("LIBRARY_LOAD_FAILED", e)),
    [],
  );
  const reload = useCallback(
    () => load().then(apply).catch(fail),
    [apply, fail],
  );

  useEffect(() => {
    if (!books) return;
    coverPassRequested.current = true;
    if (coverPassRunning.current) return;
    coverPassRunning.current = true;
    void (async () => {
      try {
        while (coverPassRequested.current) {
          coverPassRequested.current = false;
          const byHash = new Map(
            latest.current.map((book) => [book.hash, book]),
          );
          await renderCovers(byHash, () => void reload());
        }
      } catch (error) {
        logFailure("COVERS_FAILED", error);
      } finally {
        coverPassRunning.current = false;
      }
    })();
  }, [books, reload]);

  useEffect(() => {
    coversDir()
      .then(setCoverDir)
      .catch((e: unknown) => setError(logFailure("COVERS_DIR_FAILED", e)));
    void reload();
    const unlisten = [
      onScanProgress(setProgress),
      Promise.resolve(
        onSettingsSynced((keys) => {
          if (
            touches(
              keys,
              "group.",
              "member.",
              "tag.",
              "title.",
              "readMark.",
              "favourite.",
            )
          )
            void reload();
        }),
      ),
      onScanned((r) => {
        setProgress(null);
        setScanFailure(scanError(r));
        if (r.report) setLastReport(r.report);
        void reload();
      }),
    ];
    // A delete from another device; its downloads come through scans.
    const offChanged = onLibraryChanged(() => void reload());
    return () => {
      offChanged();
      for (const u of unlisten) void u.then((f) => f());
    };
  }, [reload]);

  return {
    books,
    shelves,
    folders,
    coverDir,
    progress,
    lastReport,
    error: error ?? scanFailure,
    reload,
  };
}
