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
  type Folder,
  type ImportReport,
  type ScanProgress,
  type Shelf,
} from "./library";
import { renderPdfCovers } from "./pdfCovers";
import { logFailure } from "../util/log";

export interface LibraryState {
  books: BookEntry[] | null;
  shelves: Shelf[];
  folders: Folder[];
  coverDir: string;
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
  const [coverDir, setCoverDir] = useState("");
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [lastReport, setLastReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanFailure, setScanFailure] = useState<string | null>(null);
  const latest = useRef<BookEntry[]>([]);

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

  const coversPass = useCallback(() => {
    const byHash = new Map(latest.current.map((b) => [b.hash, b]));
    renderPdfCovers(byHash, () => void reload()).catch((e: unknown) =>
      logFailure("PDF_COVERS_FAILED", e),
    );
  }, [reload]);

  useEffect(() => {
    coversDir()
      .then(setCoverDir)
      .catch((e: unknown) => setError(logFailure("COVERS_DIR_FAILED", e)));
    load().then(apply).then(coversPass).catch(fail);
    const unlisten = [
      onScanProgress(setProgress),
      onScanned((r) => {
        setProgress(null);
        setScanFailure(scanError(r));
        if (r.report) setLastReport(r.report);
        void reload().then(coversPass);
      }),
    ];
    return () => {
      for (const u of unlisten) void u.then((f) => f());
    };
  }, [apply, fail, reload, coversPass]);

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
