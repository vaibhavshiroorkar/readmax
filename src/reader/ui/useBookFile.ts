// Loads a book's bytes with its saved place, and the fonts you added.
import { useEffect, useState } from "react";
import {
  getPosition,
  readBook,
  setBookMeta,
  toFile,
  type BookEntry,
  type Position,
} from "../../library/books";
import { noteOpen } from "../../library/problems";
import { isLargeJump } from "../../sync/deviceFile";
import { settingsChanged } from "../../sync/signals";
import { syncBeforeOpen } from "../../sync/sync";
import { logFailure } from "../../util/log";
import type { FoliateView } from "../engine/foliate";
import { kindleLock } from "../engine/kindle";
import { toInitTarget, type InitTarget, type Locator } from "../engine/locator";
import { formatAuthors, fromLanguageMap, realTitle } from "../engine/metadata";
import { pdfLock } from "../engine/pdfSupport";
import { loadUserFonts, type FontFile } from "../settings/userFonts";

/** Another device moved this book a long way since this one last read it. */
export interface SyncedJump {
  device: string;
  /** Where this device was, to offer a way back. */
  from: Locator;
  to: Locator;
}

export type Load =
  | { kind: "loading" }
  | {
      kind: "ready";
      file: File;
      start: InitTarget | null;
      jump: SyncedJump | null;
    }
  | { kind: "failed"; message: string };

/** The saved place after a quick sync, and the jump sync made, if large. */
async function syncedPosition(
  hash: string,
): Promise<[Position | null, SyncedJump | null]> {
  const before = await getPosition(hash);
  await syncBeforeOpen();
  const after = await getPosition(hash);
  const jumped =
    before &&
    after?.device &&
    after.updatedAt !== before.updatedAt &&
    isLargeJump(before.locator.fraction, after.locator.fraction);
  return [
    after,
    jumped
      ? { device: after.device!, from: before.locator, to: after.locator }
      : null,
  ];
}

/** For Library problems: a book that would not open is listed there until
 *  it opens. */
export function noteOpened(entry: BookEntry, error: string | null) {
  noteOpen(entry.hash, error).catch((e: unknown) =>
    logFailure("NOTE_OPEN_FAILED", e),
  );
}

/** Recording the open drops a To read mark (store/books.rs); sync hears of
 *  it as of any other change to the library. */
async function openBytes(entry: BookEntry): Promise<ArrayBuffer> {
  const bytes = await readBook(entry.hash);
  if (entry.readMark === "toRead") settingsChanged();
  return bytes;
}

export function useBookFile(entry: BookEntry) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  useEffect(() => {
    let cancelled = false;
    Promise.all([openBytes(entry), syncedPosition(entry.hash)])
      .then(([bytes, [position, jump]]) => {
        if (cancelled) return;
        const locked = pdfLock(entry.format) ?? kindleLock(bytes);
        if (locked) throw new Error(locked);
        setLoad({
          kind: "ready",
          file: toFile(entry, bytes),
          start: position ? toInitTarget(position.locator) : null,
          jump,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = logFailure("OPEN_FAILED", error);
        noteOpened(entry, message);
        setLoad({ kind: "failed", message });
      });
    return () => {
      cancelled = true;
    };
  }, [entry]);
  return [load, setLoad] as const;
}

export function useUserFonts() {
  const [userFonts, setUserFonts] = useState<readonly FontFile[]>([]);
  useEffect(() => {
    let cancelled = false;
    loadUserFonts().then(
      (files) => {
        if (!cancelled) setUserFonts(files);
      },
      (error: unknown) => logFailure("FONTS load failed", error),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return [userFonts, setUserFonts] as const;
}

/** Saves the title and author the file itself gives. Returns the title. */
export function noteMeta(entry: BookEntry, view: FoliateView): string | null {
  const metadata = view.book.metadata;
  const title = realTitle(
    fromLanguageMap(metadata?.title as string),
    entry.fileName,
  );
  const author =
    formatAuthors(metadata?.author as Parameters<typeof formatAuthors>[0]) ||
    null;
  if (title !== entry.title || author !== entry.author)
    setBookMeta(entry.hash, title, author).catch((e: unknown) =>
      logFailure("META_FAILED", e),
    );
  return title;
}
