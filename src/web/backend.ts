// The web version's answers to the page's `invoke` calls. Books live in the
// browser: their bytes in a BookStore (IndexedDB in the page), their entries
// and places in a Storage (localStorage). Commands the web cannot do reject
// with a clear message, and the web UI hides the features that need them.
import type { BookEntry, Position } from "../library/books";
import { BOOK_FORMATS, FORMAT_NAMES } from "../library/formats";
import type { Locator } from "../reader/engine/locator";

/** Where book bytes are kept between visits. */
export interface BookStore {
  get(hash: string): Promise<ArrayBuffer | undefined>;
  put(hash: string, bytes: ArrayBuffer): Promise<void>;
  delete(hash: string): Promise<void>;
}

/** The part of localStorage the backend uses. */
export type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** How many opened books the browser keeps, newest first. */
export const KEPT_BOOKS = 5;

const RECENT_KEY = "readmax.web.recent";
const positionKey = (hash: string) => `readmax.web.position.${hash}`;

export class NotOnWeb extends Error {
  constructor(command: string) {
    super(
      `"${command}" needs the Readmax app: the web version only reads books.`,
    );
    this.name = "NotOnWeb";
  }
}

export function formatOf(fileName: string): string | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return BOOK_FORMATS.includes(ext) ? ext : null;
}

/** The book's id: the first 32 hex digits of its SHA-256. */
export async function hashBytes(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 32);
}

export function newEntry(
  hash: string,
  fileName: string,
  now: number,
): BookEntry {
  const format = formatOf(fileName);
  if (!format) throw new Error(`Readmax opens ${FORMAT_NAMES} files.`);
  return {
    hash,
    path: fileName,
    fileName,
    title: null,
    customTitle: null,
    author: null,
    format,
    series: null,
    seriesIndex: null,
    seriesSource: null,
    pageCount: null,
    coverVersion: -1,
    customCoverVersion: null,
    addedAt: now,
    lastOpened: now,
    copies: 1,
    progress: null,
    readMark: null,
    shelves: [],
    tags: [],
  };
}

type Args = Record<string, unknown>;

export class WebBackend {
  constructor(
    private readonly kv: KeyValue,
    private readonly books: BookStore,
    private readonly now: () => number = Date.now,
  ) {}

  recent(): BookEntry[] {
    const raw = this.kv.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as BookEntry[]) : [];
  }

  private saveRecent(list: BookEntry[]) {
    this.kv.setItem(RECENT_KEY, JSON.stringify(list));
  }

  /** Keeps a file the user picked and returns its entry, newest first in
   *  the recent list. Books past KEPT_BOOKS lose their bytes and place. */
  async addFile(file: File): Promise<BookEntry> {
    if (!formatOf(file.name))
      throw new Error(`Readmax opens ${FORMAT_NAMES} files.`);
    const bytes = await file.arrayBuffer();
    const hash = await hashBytes(bytes);
    const old = this.recent().find((b) => b.hash === hash);
    const entry = old
      ? { ...old, lastOpened: this.now() }
      : newEntry(hash, file.name, this.now());
    await this.books.put(hash, bytes);
    const list = [entry, ...this.recent().filter((b) => b.hash !== hash)];
    for (const gone of list.slice(KEPT_BOOKS)) {
      await this.books.delete(gone.hash);
      this.kv.removeItem(positionKey(gone.hash));
    }
    this.saveRecent(list.slice(0, KEPT_BOOKS));
    return entry;
  }

  /** Forgets a book: its bytes, its place and its entry. */
  async remove(hash: string): Promise<void> {
    await this.books.delete(hash);
    this.kv.removeItem(positionKey(hash));
    this.saveRecent(this.recent().filter((b) => b.hash !== hash));
  }

  private updateEntry(hash: string, change: (b: BookEntry) => BookEntry) {
    this.saveRecent(
      this.recent().map((b) => (b.hash === hash ? change(b) : b)),
    );
  }

  async invoke(command: string, args: Args = {}): Promise<unknown> {
    switch (command) {
      case "recent_books":
        return this.recent().slice(0, Number(args.limit ?? KEPT_BOOKS));
      case "read_book": {
        const bytes = await this.books.get(String(args.hash));
        if (!bytes)
          throw new Error("This book is no longer kept in the browser.");
        return bytes;
      }
      case "get_position": {
        const raw = this.kv.getItem(positionKey(String(args.hash)));
        return raw ? (JSON.parse(raw) as Position) : null;
      }
      case "save_position": {
        const hash = String(args.hash);
        const locator = args.locator as Locator;
        const position: Position = {
          locator,
          updatedAt: this.now(),
          device: null,
        };
        this.kv.setItem(positionKey(hash), JSON.stringify(position));
        this.updateEntry(hash, (b) => ({ ...b, progress: locator.fraction }));
        return null;
      }
      // The web version has no library, so no list of its problems.
      case "note_open":
        return undefined;
      case "set_book_meta":
        this.updateEntry(String(args.hash), (b) => ({
          ...b,
          customTitle: (args.title as string | null) ?? null,
          author: (args.author as string | null) ?? b.author,
        }));
        return null;
      case "list_fonts":
        return [];
      case "get_app_settings":
        return { closeToTray: false };
      case "search_web": {
        const q = encodeURIComponent(String(args.text));
        window.open(`https://www.google.com/search?q=${q}`, "_blank");
        return null;
      }
      default:
        throw new NotOnWeb(command);
    }
  }
}
