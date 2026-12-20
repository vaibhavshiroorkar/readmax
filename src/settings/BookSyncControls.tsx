// Book sync's texts and state for Account's Sync section (SyncSection).
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { accessToken } from "../account/google";
import {
  bookSyncStatus,
  onBookSyncStatus,
  type BookSyncStatus,
} from "../sync/books/bookSync";
import { freeSpace } from "../sync/books/driveBooks";
import { sinceText } from "./SyncControls";

/** "4.2 GB", "310 MB", "12 KB". */
export function sizeText(bytes: number): string {
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

export interface Summary {
  books: number;
  bytes: number;
  free: number | null;
}

export async function summary(): Promise<Summary> {
  const lib = await invoke<{ books: { size: number }[] }>("book_sync_library");
  const token = await accessToken();
  return {
    books: lib.books.length,
    bytes: lib.books.reduce((sum, b) => sum + b.size, 0),
    free: token ? await freeSpace(token) : null,
  };
}

export function useBookSyncStatus(): BookSyncStatus {
  const [status, setStatus] = useState(bookSyncStatus);
  useEffect(() => onBookSyncStatus(setStatus), []);
  return status;
}

/** What the current run is doing, or how the last one ended. */
export function progressText(s: BookSyncStatus, now: number): string {
  if (s.running) {
    if (s.action === "uploading" && s.total > 0)
      return `Copying books to Drive: ${s.done} of ${s.total}`;
    if (s.action === "downloading" && s.total > 0)
      return `Getting books from Drive: ${s.done} of ${s.total}`;
    return "Syncing books...";
  }
  return s.lastSynced
    ? `Books synced ${sinceText(s.lastSynced, now)}.`
    : "Books not synced yet.";
}

/** Books left for later, and why; empty when none wait. */
export function waitingText(s: BookSyncStatus): string[] {
  const n = (count: number) => `${count} book${count === 1 ? "" : "s"}`;
  const verb = (count: number, one: string, many: string) =>
    count === 1 ? one : many;
  const lines: string[] = [];
  if (s.waitingForUpload)
    lines.push(
      `${n(s.waitingForUpload)} waiting for another device to upload.`,
    );
  if (s.waitingForWifi)
    lines.push(
      `${n(s.waitingForWifi)} ${verb(s.waitingForWifi, "waits", "wait")} for Wi-Fi.`,
    );
  if (s.waitingForSpace)
    lines.push(
      `${n(s.waitingForSpace)} ${verb(s.waitingForSpace, "stays", "stay")} in Drive: this phone is low on space.`,
    );
  if (s.driveFull)
    lines.push(
      `${n(s.driveFull)} not copied: your Google Drive is almost full.`,
    );
  return lines;
}
