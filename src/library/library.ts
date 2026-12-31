// Typed calls into the Rust library commands (src-tauri/src/library/commands.rs).
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { BookEntry, ReadMark } from "./books";
import { waitForScans } from "./refresh";
import { settingsChanged } from "../sync/signals";

export interface Folder {
  id: number;
  path: string;
  addedAt: number;
  lastScanAt: number | null;
  books: number;
}

export interface Shelf {
  id: number;
  name: string;
  createdAt: number;
  /** The place among its siblings, set by hand; null when never placed. */
  position: number | null;
}

export interface FileEntry {
  path: string;
  folderId: number | null;
  missing: boolean;
  /** The provider's name, when the path holds none (an Android id URI). */
  name: string | null;
}

export interface LibraryFile extends FileEntry {
  hash: string;
}

export interface Rules {
  /** Gitignore-style lines applied to every folder. */
  exclude: string[];
  minPdfKb: number;
  minPdfPages: number;
}

export type Reason =
  | { kind: "rule"; pattern: string }
  | { kind: "ignoreFile"; pattern: string; file: string }
  | { kind: "pdfTooSmall"; minKb: number }
  | { kind: "pdfTooFewPages"; min: number };

export interface SkipGroup {
  reason: Reason;
  count: number;
  examples: string[];
}

export interface Preview {
  path: string;
  byFormat: Record<string, number>;
  new: number;
  changed: number;
  unchanged: number;
  gone: number;
  skipped: SkipGroup[];
  warnings: string[];
  minPdfPages: number;
}

export interface ImportReport {
  folderId: number;
  added: number;
  updated: number;
  unchanged: number;
  missing: number;
  skippedPages: number;
  problems: string[];
}

export interface ScanProgress {
  folderId: number;
  done: number;
  total: number;
}

export interface ScanResult {
  folderId: number;
  report: ImportReport | null;
  error: string | null;
}

export const libraryBooks = (): Promise<BookEntry[]> => invoke("library_books");
export const libraryFiles = (): Promise<LibraryFile[]> =>
  invoke("library_files");
export const libraryFolders = (): Promise<Folder[]> =>
  invoke("library_folders");
/** Shows the folder dialog and previews the import. Null when cancelled. */
/** Dev builds: a path stored under this key stands in for the folder dialog,
 *  so automated checks can drive the real "Add a folder" flow. */
export const DEBUG_FOLDER_KEY = "readmax.debugFolder";

export function pickLibraryFolder(): Promise<Preview | null> {
  const path = import.meta.env.DEV
    ? sessionStorage.getItem(DEBUG_FOLDER_KEY)
    : null;
  return path
    ? invoke("debug_pick_folder", { path })
    : invoke("pick_library_folder");
}
export const addPickedFolder = (): Promise<Folder> =>
  invoke("add_picked_folder");
/** Drops the picked folder; on Android this gives back its read access. */
export const cancelPickedFolder = (): Promise<void> =>
  invoke("cancel_picked_folder");
export const previewFolder = (id: number): Promise<Preview> =>
  invoke("preview_folder", { id });
/** Rescans one folder, or all when id is null. */
export const rescanFolder = (id: number | null): Promise<void> =>
  invoke("rescan_folder", { id });
export const removeFolder = (id: number): Promise<void> =>
  invoke("remove_folder", { id });
export const getRules = (): Promise<Rules> => invoke("get_rules");
export const setRules = (rules: Rules): Promise<void> =>
  invoke("set_rules", { rules });
export const defaultRules = (): Promise<Rules> => invoke("default_rules");
export const bookFiles = (hash: string): Promise<FileEntry[]> =>
  invoke("book_files", { hash });
export const deleteBook = (hash: string): Promise<void> =>
  invoke("delete_book", { hash });
export const setSeries = (
  hash: string,
  series: string | null,
  index: number | null,
): Promise<void> => invoke("set_series", { hash, series, index });
/** Calls a command that changes groups, tags or tier lists, then tells sync. */
export function organize<T>(
  cmd: string,
  args: Record<string, unknown>,
): Promise<T> {
  return invoke<T>(cmd, args).then((r) => {
    settingsChanged();
    return r;
  });
}

export const setTags = (hash: string, tags: string[]): Promise<void> =>
  organize("set_tags", { hash, tags });
/** Shows the book under `title` everywhere, without touching its file.
 *  Null or blank goes back to the book's own title. Syncs like tags do. */
export const renameBook = (hash: string, title: string | null): Promise<void> =>
  organize("set_book_title", { hash, title: title?.trim() || null });
/** Marks the books by hand, or with null gives them back the status their
 *  progress says. Never touches a reading place. Syncs like tags do. */
export const setReadMark = (
  hashes: string[],
  mark: ReadMark | null,
): Promise<void> => organize("set_read_mark", { hashes, mark });
/** Adds the books to the favourites or takes them out. Syncs like tags do. */
export const setFavourite = (
  hashes: string[],
  favourite: boolean,
): Promise<void> => organize("set_favourite", { hashes, favourite });
export const listShelves = (): Promise<Shelf[]> => invoke("list_shelves");
export const createShelf = (name: string): Promise<Shelf> =>
  organize("create_shelf", { name });
/** Renames a group and every group below it: "Fiction" to "Books/Fiction".
 *  Places keep their own groups, so they do not follow. */
export const renameGroup = (from: string, to: string): Promise<void> =>
  organize("rename_group", { from, to });
/** Places one level's groups in the order given, first to last. */
export const orderGroups = (ids: number[]): Promise<void> =>
  organize("order_groups", { ids });
/** Deletes a group; `subgroups` false moves its subgroups up a level. */
export const deleteGroup = (path: string, subgroups: boolean): Promise<void> =>
  organize("delete_group", { path, subgroups });
/** Adds the books to `add`, takes them off `remove`, or both: a move. */
export const changeShelves = (
  hashes: string[],
  add: number | null,
  remove: number | null,
): Promise<void> => organize("change_shelves", { hashes, add, remove });
export interface CoverDirs {
  cached: string;
  custom: string;
}

export const coversDir = (): Promise<CoverDirs> => invoke("covers_dir");
export const coversToRender = (): Promise<string[]> =>
  invoke("covers_to_render");
export const MAX_COVER_BYTES = 20 * 1024 * 1024;

export async function saveCover(
  hash: string,
  image: Blob,
  custom = false,
): Promise<number> {
  if (image.size > MAX_COVER_BYTES)
    throw new Error("Cover image must be 20 MB or smaller.");
  return invoke("save_cover", new Uint8Array(await image.arrayBuffer()), {
    headers: custom ? { hash, "cover-kind": "custom" } : { hash },
  });
}

export const resetCustomCover = (hash: string): Promise<void> =>
  invoke("reset_custom_cover", { hash });
export const markNoCover = (hash: string): Promise<void> =>
  invoke("mark_no_cover", { hash });

export function onScanProgress(
  cb: (p: ScanProgress) => void,
): Promise<UnlistenFn> {
  return listen<ScanProgress>("library:progress", (e) => cb(e.payload));
}

export function onScanned(cb: (r: ScanResult) => void): Promise<UnlistenFn> {
  return listen<ScanResult>("library:scanned", (e) => cb(e.payload));
}

/** Longest a pull to refresh waits for the scans to finish. A big folder
 *  keeps scanning after; its books appear when it ends. */
const REFRESH_WAIT_MS = 30_000;

/** Rescans every folder and resolves when each has reported, or at the
 *  time limit. */
export async function rescanAll(folderIds: readonly number[]): Promise<void> {
  // Listen before asking, so a fast scan cannot finish unheard.
  let report: ((folderId: number) => void) | null = null;
  const unlisten = await onScanned((r) => report?.(r.folderId));
  try {
    const done = waitForScans(
      folderIds,
      (cb) => {
        report = cb;
        return () => (report = null);
      },
      REFRESH_WAIT_MS,
    );
    await rescanFolder(null);
    if ((await done) === "timeout")
      console.warn(
        `Pull to refresh: scans still running after ${REFRESH_WAIT_MS} ms; their books appear when they end.`,
      );
  } finally {
    unlisten();
  }
}

export function coverUrl(
  dir: string,
  key: string,
  version: number | null,
): string | null {
  if (version === null || version <= 0 || !dir) return null;
  const sep = dir.includes("\\") ? "\\" : "/";
  return `${convertFileSrc(`${dir}${sep}${key}.jpg`)}?v=${version}`;
}

/** Android document ids look like "primary:Books/Dune.epub" (internal
 *  storage) or "1234-ABCD:Books" (an SD card). A Windows drive is one letter. */
const VOLUME = /^([^:/\\]{2,}):(.*)$/;

/** Where the web version keeps its books (src-tauri/web/src/library.rs). */
const BROWSER = "browser:/";

/** A file or folder as the user knows it. Android content:// URIs and
 *  document ids become their place in storage; other paths stay as they are. */
export function displayPath(path: string): string {
  if (path.startsWith(BROWSER)) return path.slice(BROWSER.length);
  let id = path;
  if (path.startsWith("content://")) {
    const encoded = path.split("/document/")[1] ?? path.split("/tree/")[1];
    if (encoded === undefined) return path;
    try {
      id = decodeURIComponent(encoded);
    } catch {
      return path; // Not valid percent-encoding: show it raw.
    }
  }
  const m = VOLUME.exec(id);
  if (!m) return id;
  const [, volume, rest] = m;
  return volume === "primary" ? rest : `SD card ${volume}/${rest}`;
}

/** A path shown relative to `root` when it lies inside it. */
function relativeTo(rawPath: string, rawRoot?: string): string {
  const path = displayPath(rawPath);
  if (!rawRoot) return path;
  const root = displayPath(rawRoot);
  const prefix = root.replace(/[\\/]+$/, "");
  const rest = path.slice(prefix.length);
  return path.startsWith(prefix) && /^[\\/]/.test(rest) ? rest.slice(1) : path;
}

/** Plain-language reason a file or folder was left out. Paths inside `root`,
 *  the folder being added, are shown relative to it. */
export function describeReason(r: Reason, root?: string): string {
  switch (r.kind) {
    case "rule":
      return `Your rule "${r.pattern}"`;
    case "ignoreFile":
      return `"${r.pattern}" in ${relativeTo(r.file, root)}`;
    case "pdfTooSmall":
      return `PDFs under ${r.minKb} KB`;
    case "pdfTooFewPages":
      return `PDFs under ${r.min} pages`;
  }
}

/** "212 EPUB, 37 PDF, 5 CBZ" */
export function formatCounts(byFormat: Record<string, number>): string {
  return Object.entries(byFormat)
    .sort((a, b) => b[1] - a[1])
    .map(([f, n]) => `${n} ${f.toUpperCase()}`)
    .join(", ");
}

/** The message a finished scan leaves on screen: null once a scan succeeds,
 *  so an old failure does not linger. */
export function scanError(r: ScanResult): string | null {
  return r.error ? `Scan failed: ${r.error}` : null;
}

/** "2 added, 1 short PDF left out" */
export function describeReport(r: ImportReport): string {
  const parts = [
    r.added && `${r.added} added`,
    r.updated && `${r.updated} updated`,
    r.missing && `${r.missing} now missing`,
    r.skippedPages &&
      `${r.skippedPages} short ${r.skippedPages === 1 ? "PDF" : "PDFs"} left out`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "No changes";
}
