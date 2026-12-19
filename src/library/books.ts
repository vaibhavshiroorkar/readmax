// Typed calls into the Rust book commands (src-tauri/src/books/commands.rs).
import { invoke } from "@tauri-apps/api/core";
import type { Locator } from "../reader/engine/locator";

export interface BookEntry {
  /** Partial MD5 of the content: the book's id. */
  hash: string;
  /** The best known path: a present copy if there is one. */
  path: string;
  fileName: string;
  /** The book's own title, from its file. */
  title: string | null;
  /** The title the user gave it (Rename); shown in place of `title`. */
  customTitle: string | null;
  author: string | null;
  /** epub, pdf or cbz. */
  format: string;
  series: string | null;
  seriesIndex: number | null;
  /** epub3, calibre, comicinfo, filename, folder or user. */
  seriesSource: string | null;
  pageCount: number | null;
  /** 0: no cover cached yet, -1: none can be made, else a version stamp. */
  coverVersion: number;
  customCoverVersion: number | null;
  /** Unix time in milliseconds. */
  addedAt: number;
  /** Unix time in milliseconds; 0 means never opened. */
  lastOpened: number;
  /** Present copies: 0 means missing, 2 or more means duplicates. */
  copies: number;
  /** 0 to 1, from the saved position. */
  progress: number | null;
  shelves: number[];
  tags: string[];
}

export interface Position {
  locator: Locator;
  updatedAt: number;
  /** The device whose page turn this was (sync); null for this device. */
  device: string | null;
}

/** Adds a book from the system file dialog. Null when the user cancels. */
export function pickBook(): Promise<BookEntry | null> {
  return invoke("pick_book");
}

export function recentBooks(limit = 20): Promise<BookEntry[]> {
  return invoke("recent_books", { limit });
}

/** The file's bytes. Fails if the file is gone or changed since it was opened. */
export function readBook(
  hash: string,
  recordOpen = true,
): Promise<ArrayBuffer> {
  return invoke("read_book", { hash, recordOpen });
}

export function setBookMeta(
  hash: string,
  title: string | null,
  author: string | null,
): Promise<void> {
  return invoke("set_book_meta", { hash, title, author });
}

export function getPosition(hash: string): Promise<Position | null> {
  return invoke("get_position", { hash });
}

export function savePosition(hash: string, locator: Locator): Promise<void> {
  return invoke("save_position", { hash, locator });
}

const MIME_TYPES: Record<string, string> = {
  epub: "application/epub+zip",
  pdf: "application/pdf",
  cbz: "application/vnd.comicbook+zip",
};

/** Wraps book bytes in a File, which foliate-js opens. */
export function toFile(entry: BookEntry, bytes: ArrayBuffer): File {
  const ext = entry.fileName.split(".").pop()?.toLowerCase() ?? "";
  return new File([bytes], entry.fileName, {
    type: MIME_TYPES[ext] ?? "application/octet-stream",
  });
}
