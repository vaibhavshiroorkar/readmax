// Account, signed in: one Sync switch for books, reading progress and
// settings, with each part, mobile data and Sync now under Advanced.
import { useEffect, useState } from "react";
import { signIn } from "../account/google";
import {
  bookSyncNow,
  mobileDataAllowed,
  setBookSyncOn,
  setUseMobileData,
} from "../sync/books/bookSync";
import type { Direction } from "../sync/direction";
import {
  setSyncDirection,
  setSyncOn,
  syncDirection,
  syncNow,
} from "../sync/sync";
import { useSyncStatus } from "../sync/useSync";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import {
  progressText,
  sizeText,
  summary,
  useBookSyncStatus,
  waitingText,
  type Summary,
} from "./BookSyncControls";
import { sinceText, useNow } from "./SyncControls";

export type SwitchState = "on" | "off" | "mixed";

export function switchState(progress: boolean, books: boolean): SwitchState {
  if (progress && books) return "on";
  if (!progress && !books) return "off";
  return "mixed";
}

/** The line under the switch. */
export function switchNote(progress: boolean, books: boolean): string {
  switch (switchState(progress, books)) {
    case "on":
      return "Your books, your place in each book, groups, tags and settings, on all your devices.";
    case "off":
      return "Books and places stay on this device.";
    case "mixed":
      return progress
        ? "Only your place in each book, groups, tags and settings sync. Books are off under Advanced."
        : "Only books sync. Progress and settings are off under Advanced.";
  }
}

export const DIRECTIONS: [Direction, string][] = [
  ["both", "Both ways"],
  ["send", "Send only"],
  ["receive", "Receive only"],
];

/** The line under the direction buttons. */
export function directionNote(d: Direction): string {
  switch (d) {
    case "both":
      return "Changes and deletes on any device reach all of them.";
    case "send":
      return "This device sends its changes. Nothing from your other devices changes it: no new books, no deletes, no places or settings.";
    case "receive":
      return "This device takes your other devices' changes and sends none. What you change here stays here.";
  }
}

/** "13 books, 590 KB. You have 14 GB free; ..." */
function summaryText(s: Summary): string {
  const books = `${s.books} book${s.books === 1 ? "" : "s"}, ${sizeText(s.bytes)}.`;
  return s.free === null
    ? books
    : `${books} You have ${sizeText(s.free)} free; Gmail and Photos use the same space.`;
}

/** On/Off buttons; neither is pressed when `value` is null. */
function OnOff({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: boolean | null;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <>
      <p className="sheet-label">{label}</p>
      <div className="seg" role="group" aria-label={label}>
        {(
          [
            [true, "On"],
            [false, "Off"],
          ] as const
        ).map(([on, text]) => (
          <button
            key={text}
            aria-pressed={value === on}
            disabled={disabled}
            onClick={() => onChange(on)}
          >
            {text}
          </button>
        ))}
      </div>
    </>
  );
}

export function SyncSection() {
  const places = useSyncStatus();
  const books = useBookSyncStatus();
  const now = useNow();
  const [info, setInfo] = useState<Summary | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileData, setMobileData] = useState(mobileDataAllowed);
  const [direction, setDirection] = useState(syncDirection);
  const state = switchState(places.on, books.on);
  // Open from the start when the parts differ or sync runs one way only;
  // after that, the user's.
  const [advanced, setAdvanced] = useState(
    state === "mixed" || direction !== "both",
  );

  useEffect(() => {
    let live = true;
    summary().then(
      (s) => live && setInfo(s),
      (e: unknown) => live && setError(logFailure("SYNC summary", e)),
    );
    return () => {
      live = false;
    };
  }, [books.on]);

  /** Book sync needs the Readmax folder in Drive: Google asks once. */
  async function turnBooksOn() {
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

  async function turnAll(on: boolean) {
    setSyncOn(on);
    if (!on) setBookSyncOn(false);
    else if (!books.on) await turnBooksOn();
  }

  function syncAllNow() {
    if (places.on) void syncNow();
    if (books.on) void bookSyncNow();
  }

  const placesLine = places.lastSynced
    ? `Places synced ${sinceText(places.lastSynced, now)}.`
    : "Places not synced yet.";

  return (
    <div className="settings-sync">
      <OnOff
        label="Sync"
        value={state === "mixed" ? null : state === "on"}
        disabled={asking}
        onChange={(on) => void turnAll(on)}
      />
      <p className="settings-note">
        {asking ? "Asking Google..." : switchNote(places.on, books.on)}
      </p>
      {!books.on && info && (
        <p className="settings-note">
          Books go to a Readmax folder in your Google Drive: {summaryText(info)}
        </p>
      )}
      {books.on && (
        <p className="settings-note" role="status">
          {progressText(books, now)}
        </p>
      )}
      {books.on &&
        waitingText(books).map((line) => (
          <p key={line} className="settings-note">
            {line}
          </p>
        ))}
      {places.on && (
        <p className="settings-note" role="status">
          {places.running ? "Syncing..." : placesLine}
        </p>
      )}
      {[error, books.on && books.error, places.on && places.error]
        .filter((e): e is string => !!e)
        .map((e) => (
          <p key={e} className="settings-error" role="alert">
            {e}
          </p>
        ))}

      <details
        className="settings-advanced"
        open={advanced}
        onToggle={(e) => setAdvanced(e.currentTarget.open)}
      >
        <summary>Advanced</summary>
        <div className="settings-advanced-body">
          <OnOff
            label="Books"
            value={books.on}
            disabled={asking}
            onChange={(on) => (on ? void turnBooksOn() : setBookSyncOn(false))}
          />
          <p className="settings-note">
            Copies of your books in a Readmax folder in your Google Drive.
            {books.on && info && ` ${summaryText(info)}`}
          </p>
          <OnOff
            label="Progress and settings"
            value={places.on}
            onChange={setSyncOn}
          />
          <p className="settings-note">
            Your place in each book, places, groups, tags, book order, reading
            style, look, catalogs and sites. Text size, margins and tap zones
            stay per device. Kept in a hidden folder in your Drive that only
            Readmax can read.
          </p>
          {state !== "off" && (
            <>
              <p className="sheet-label">Direction</p>
              <div className="seg" role="group" aria-label="Direction">
                {DIRECTIONS.map(([d, text]) => (
                  <button
                    key={d}
                    aria-pressed={direction === d}
                    onClick={() => {
                      setDirection(d);
                      setSyncDirection(d);
                      if (books.on) void bookSyncNow();
                    }}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <p className="settings-note">{directionNote(direction)}</p>
            </>
          )}
          {isAndroid && books.on && (
            <OnOff
              label="Use mobile data for books"
              value={mobileData}
              onChange={(on) => {
                setMobileData(on);
                setUseMobileData(on);
              }}
            />
          )}
          {state !== "off" && (
            <button
              className="settings-link"
              disabled={places.running || books.running}
              onClick={syncAllNow}
            >
              Sync now
            </button>
          )}
          {books.on && (
            <p className="settings-note">
              Delete a book in Readmax to delete it on all your devices. Its
              copy goes to Drive's trash for 30 days.
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
