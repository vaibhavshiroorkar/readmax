// Typed calls into the Rust book commands (src-tauri/src/books/commands.rs).
import { invoke } from "@tauri-apps/api/core";
import type { Locator } from "../reader/locator";

export interface BookEntry {
  /** Partial MD5 of the content: the book's id. */
  hash: string;
  path: string;
  fileName: string;
  title: string | null;
  author: string | null;
  /** Unix time in milliseconds. */
  lastOpened: number;
}

export interface Position {
  locator: Locator;
  updatedAt: number;
}

/** Shows the system file dialog. Null when the user cancels. */
export function pickBook(): Promise<BookEntry | null> {
  return invoke("pick_book");
}

export function recentBooks(limit = 20): Promise<BookEntry[]> {
  return invoke("recent_books", { limit });
}

/** The file's bytes. Fails if the file is gone or changed since it was opened. */
export function readBook(hash: string): Promise<ArrayBuffer> {
  return invoke("read_book", { hash });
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
