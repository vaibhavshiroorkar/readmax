// Account, signed in: book sync. Off until the user agrees once, after
// seeing how much goes to their Drive; then Google asks for the second
// permission (the Readmax folder in My Drive).
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { accessToken, signIn } from "../account/google";
import {
  bookSyncNow,
  bookSyncStatus,
  onBookSyncStatus,
  setBookSyncOn,
  setUseMobileData,
  mobileDataAllowed,
  type BookSyncStatus,
} from "../sync/books/bookSync";
import { freeSpace } from "../sync/books/driveBooks";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { sinceText, useNow } from "./SyncControls";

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

interface Summary {
  books: number;
  bytes: number;
  free: number | null;
}

async function summary(): Promise<Summary> {
  const lib = await invoke<{ books: { size: number }[] }>("book_sync_library");
  const token = await accessToken();
  return {
    books: lib.books.length,
    bytes: lib.books.reduce((sum, b) => sum + b.size, 0),
    free: token ? await freeSpace(token) : null,
  };
}

function useBookSyncStatus(): BookSyncStatus {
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

export function BookSyncControls() {
  const status = useBookSyncStatus();
  const [info, setInfo] = useState<Summary | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileData, setMobileData] = useState(mobileDataAllowed);
  const now = useNow();

  useEffect(() => {
    if (status.on) return;
    let live = true;
    summary().then(
      (s) => live && setInfo(s),
      (e: unknown) => live && setError(logFailure("BOOKSYNC summary", e)),
    );
    return () => {
      live = false;
    };
  }, [status.on]);

  async function turnOn() {
    setAsking(true);
    setError(null);
    try {
      await signIn({ books: true });
      setBookSyncOn(true);
    } catch (e) {
      setError(logFailure("BOOKSYNC permission", e));
    } finally {
      setAsking(false);
    }
  }

  if (!status.on)
    return (
      <div className="settings-sync">
        <p className="sheet-label">Sync books</p>
        <p className="settings-note">
          Keep the same books on all your devices. Readmax copies them to a
          Readmax folder in your Google Drive.
        </p>
        {info && (
          <p className="settings-note">
            {info.books} book{info.books === 1 ? "" : "s"},{" "}
            {sizeText(info.bytes)}.
            {info.free !== null &&
              ` You have ${sizeText(info.free)} free; Gmail and Photos use the same space.`}
          </p>
        )}
        {error && (
          <p className="settings-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="settings-primary"
          disabled={asking}
          onClick={() => void turnOn()}
        >
          {asking ? "Asking Google..." : "Sync books"}
        </button>
      </div>
    );

  return (
    <div className="settings-sync">
      <p className="sheet-label">Sync books</p>
      <p className="settings-note" role="status">
        {progressText(status, now)}
      </p>
      {waitingText(status).map((line) => (
        <p key={line} className="settings-note">
          {line}
        </p>
      ))}
      {status.error && (
        <p className="settings-error" role="alert">
          {status.error}
        </p>
      )}
      {isAndroid && (
        <>
          <p className="sheet-label">Use mobile data for books</p>
          <div className="seg">
            {(
              [
                [true, "On"],
                [false, "Off"],
              ] as const
            ).map(([on, label]) => (
              <button
                key={label}
                aria-pressed={mobileData === on}
                onClick={() => {
                  setMobileData(on);
                  setUseMobileData(on);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <button
        className="settings-link"
        disabled={status.running}
        onClick={() => void bookSyncNow()}
      >
        Sync books now
      </button>
      <p className="settings-note">
        Delete a book in Readmax to delete it on all your devices. Its copy goes
        to Drive's trash for 30 days.
      </p>
      <button className="settings-link" onClick={() => setBookSyncOn(false)}>
        Stop syncing books
      </button>
    </div>
  );
}
