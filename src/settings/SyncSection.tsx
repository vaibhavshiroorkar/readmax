// Account, signed in: one Sync switch for books, reading progress and
// settings, with each part, mobile data and Sync now under Advanced.
import { useEffect, useState } from "react";
import { accessToken, signIn } from "../account/google";
import {
  bookSyncNow,
  mobileDataAllowed,
  setBookSyncOn,
  setUseMobileData,
} from "../sync/books/bookSync";
import { accountChoice, saveMainDevice } from "../sync/accountDirection";
import {
  deviceId,
  errorText,
  kindOf,
  SELF_KIND,
  setSyncOn,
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

function deviceLabel(id: string, self: string) {
  const kind = id === self ? SELF_KIND : kindOf(id);
  const name =
    kind === "android" ? "Android" : kind === "windows" ? "Windows" : "Device";
  return `${name} ${id.slice(0, 4)}${id === self ? " (this device)" : ""}`;
}

export function directionNote(main: string | null, self: string): string {
  if (main === null)
    return "Changes and deletes sync both ways across this account.";
  if (main === self)
    return "Only this device sends changes and deletes. Other devices receive them.";
  return "Only the main device sends changes and deletes. Changes here stay on this device.";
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
  const choice = accountChoice();
  const self = deviceId();
  const [saving, setSaving] = useState(false);
  async function changeDirection(main: string | null) {
    setSaving(true);
    setError(null);
    try {
      const token = await accessToken();
      if (!token) throw new Error("Sign in to change sync direction.");
      await saveMainDevice(token, main);
      syncAllNow();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }
  const state = switchState(places.on, books.on);
  // Open from the start when the parts differ or sync runs one way only;
  // after that, the user's.
  const [advanced, setAdvanced] = useState(state === "mixed" || !!choice?.main);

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
              <label className="sheet-label" htmlFor="sync-direction">
                Direction for this account
              </label>
              {choice ? (
                <>
                  <select
                    className="settings-direction"
                    id="sync-direction"
                    value={choice.main ?? ""}
                    disabled={saving || places.running || books.running}
                    onChange={(e) =>
                      void changeDirection(e.currentTarget.value || null)
                    }
                  >
                    <option value="">Both ways</option>
                    {choice.devices.map((id) => (
                      <option key={id} value={id}>
                        Main device: {deviceLabel(id, self)}
                      </option>
                    ))}
                  </select>
                  <p className="settings-note" role="status">
                    {saving
                      ? "Saving direction..."
                      : directionNote(choice.main, self)}
                  </p>
                </>
              ) : (
                <p className="settings-note">
                  Waiting for the account's sync direction.
                </p>
              )}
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
              disabled={saving || places.running || books.running}
              onClick={syncAllNow}
            >
              Sync now
            </button>
          )}
          {books.on && choice && !choice.main && (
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
