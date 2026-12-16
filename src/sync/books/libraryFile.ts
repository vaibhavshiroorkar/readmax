// Each device's list of its books, in the hidden app-data folder next to
// its positions file: what it has, and what it deleted. The union over all
// devices, newest entry per book winning, is the library every device shows
// (docs/superpowers/specs/2026-12-15-book-sync-design.md, "What goes where").
// Only its device writes a file, so two devices never write the same one.

/** A book as one device last saw it: present, or deleted at `at`. */
export interface LibraryEntry {
  hash: string;
  /** Unix ms: when the book entered that library, or when it was deleted. */
  at: number;
  deleted: boolean;
  title?: string | null;
  author?: string | null;
  format?: string;
  size?: number;
}

export interface LibraryFile {
  version: 1;
  device: string;
  books: LibraryEntry[];
}

const PREFIX = "library-";
const SUFFIX = ".json";

export function libraryFileName(device: string): string {
  return `${PREFIX}${device}${SUFFIX}`;
}

/** The device a file belongs to, or null for a file that is not a list. */
export function libraryDeviceOf(name: string): string | null {
  if (!name.startsWith(PREFIX) || !name.endsWith(SUFFIX)) return null;
  return name.slice(PREFIX.length, -SUFFIX.length) || null;
}

export function buildLibraryFile(
  device: string,
  books: LibraryEntry[],
): string {
  const file: LibraryFile = { version: 1, device, books };
  return JSON.stringify(file);
}

function isEntry(value: unknown): value is LibraryEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.hash === "string" &&
    e.hash.length > 0 &&
    typeof e.at === "number" &&
    typeof e.deleted === "boolean"
  );
}

/** Reads another device's list. Throws on a file a newer Readmax wrote. */
export function parseLibraryFile(text: string): LibraryFile {
  const data = JSON.parse(text) as Partial<LibraryFile>;
  if (data.version !== 1)
    throw new Error(`library file version ${String(data.version)} is not 1`);
  if (typeof data.device !== "string" || !data.device)
    throw new Error("library file names no device");
  if (!Array.isArray(data.books)) throw new Error("library file has no books");
  return { version: 1, device: data.device, books: data.books.filter(isEntry) };
}

/** The newest entry per book. A tie keeps the entry seen first, so list
 *  this device's own entries first to keep the local state on a tie. */
export function newestEntries(
  lists: readonly (readonly LibraryEntry[])[],
): Map<string, LibraryEntry> {
  const best = new Map<string, LibraryEntry>();
  for (const list of lists)
    for (const e of list) {
      const seen = best.get(e.hash);
      if (!seen || e.at > seen.at) best.set(e.hash, e);
    }
  return best;
}
