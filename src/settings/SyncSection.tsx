// Account, signed in: one Sync switch and one status line; Books and mobile
// data under Advanced; with sync off, Sync now for a single round; then the account's devices, each with its direction.
// Progress and settings have no switch of their own: they are small, and
// the Sync switch covers them (the user, 2026-12-21: "remove junk text and
// unnecessary bloat of options").
import { useEffect, useState } from "react";
import { accessToken, signIn } from "../account/google";
import {
  bookSyncNow,
  mobileDataAllowed,
  setBookSyncOn,
  setUseMobileData,
  type BookSyncStatus,
} from "../sync/books/bookSync";
import { accountChoice, saveDirection } from "../sync/accountDirection";
import type { Direction } from "../sync/direction";
import { roundHasBooks, syncOneRound, turnSyncOff } from "../sync/oneRound";
import { errorText, setSyncOn, syncNow } from "../sync/sync";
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
import { DevicesSection, useDevices } from "./DevicesSection";
import { Toggle } from "../ui/Toggle";
import { ActionRow, Button, Expand, Section } from "./Section";
import { sinceText, useNow } from "./SyncControls";

export interface PlacesStatus {
  on: boolean;
  running: boolean;
  lastSynced: number | null;
}

/** The status under the Sync switch: one line, plus one per part that
 *  does not sync here. Empty when sync is off. */
export function statusLines(
  places: PlacesStatus,
  books: BookSyncStatus,
  info: Summary | null,
  now: number,
): string[] {
  if (!places.on && !books.on) return [];
  const lines: string[] = [];
  if (books.on && books.running) lines.push(progressText(books, now));
  else if (places.on && places.running) lines.push("Syncing...");
  else {
    const last = Math.max(
      (places.on && places.lastSynced) || 0,
      (books.on && books.lastSynced) || 0,
    );
    let line = last ? `Synced ${sinceText(last, now)}` : "Not synced yet";
    if (books.on && info)
      line += ` - ${info.books} book${info.books === 1 ? "" : "s"}, ${sizeText(info.bytes)} in Drive`;
    lines.push(line);
  }
  if (!books.on) lines.push("Books are not synced on this device.");
  if (!places.on)
    lines.push("Places and settings are not synced on this device.");
  return lines;
}

/** With sync off: how the round under way, or the last sync, stands. */
export function onceLine(
  places: PlacesStatus,
  books: BookSyncStatus,
  now: number,
): string {
  if (books.running) return progressText(books, now);
  if (places.running) return "Syncing...";
  const last = Math.max(places.lastSynced ?? 0, books.lastSynced ?? 0);
  return last ? `Synced ${sinceText(last, now)}` : "Not synced yet";
}

export function SyncSection() {
  const places = useSyncStatus();
  const books = useBookSyncStatus();
  const now = useNow();
  const [info, setInfo] = useState<Summary | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileData, setMobileData] = useState(mobileDataAllowed);
  const [saving, setSaving] = useState(false);
  const devices = useDevices(places.lastSynced);
  const anyOn = places.on || books.on;
  const [round, setRound] = useState<"none" | "running" | "done">("none");
  const busy = round === "running" || places.running || books.running;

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

  async function changeDirection(id: string, direction: Direction) {
    setSaving(true);
    setError(null);
    try {
      const token = await accessToken();
      if (!token) throw new Error("Sign in to change sync direction.");
      await saveDirection(token, id, direction);
      syncAllNow();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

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
    setRound("none");
    if (!on) return turnSyncOff();
    setSyncOn(true);
    if (!books.on) await turnBooksOn();
  }

  async function syncOnce() {
    setRound("running");
    await syncOneRound();
    setRound("done");
  }

  function syncAllNow() {
    if (places.on) void syncNow();
    if (books.on) void bookSyncNow();
  }

  const [status, ...offParts] = asking
    ? ["Asking Google..."]
    : statusLines(places, books, info, now);
  const waits = anyOn
    ? [...offParts, ...(books.on ? waitingText(books) : [])]
    : round === "done"
      ? waitingText(books, isAndroid, true)
      : [];
  const errors = [
    error,
    (books.on || !anyOn) && books.error,
    (places.on || !anyOn) && places.error,
  ]
    .filter((e): e is string => !!e)
    .filter((e, i, all) => all.indexOf(e) === i);

  return (
    <>
      <Section>
        <Toggle
          label="Sync"
          note={status}
          on={anyOn}
          disabled={asking}
          onChange={(on) => void turnAll(on)}
        />
        {!anyOn && (
          <ActionRow
            role="status"
            label={onceLine(places, books, now)}
            hint={
              roundHasBooks()
                ? "Syncs once, books too"
                : "Syncs once, without books"
            }
          >
            <Button disabled={busy} onClick={() => void syncOnce()}>
              Sync now
            </Button>
          </ActionRow>
        )}
        {waits.map((line, i) => (
          <p key={i} className="settings-note settings-warn" role="status">
            {line}
          </p>
        ))}
        {errors.map((e) => (
          <p key={e} className="settings-note settings-error" role="alert">
            {e}
          </p>
        ))}
        {anyOn && (
          <Expand
            label="Advanced"
            hint={isAndroid && books.on ? "Books, mobile data" : "Books"}
            open={!books.on}
          >
            <Toggle
              label="Books"
              note="Kept in your Drive. A delete reaches every device."
              on={books.on}
              disabled={asking}
              onChange={(on) =>
                on ? void turnBooksOn() : setBookSyncOn(false)
              }
            />
            {isAndroid && books.on && (
              <Toggle
                label="Use mobile data for books"
                on={mobileData}
                onChange={(on) => {
                  setMobileData(on);
                  setUseMobileData(on);
                }}
              />
            )}
          </Expand>
        )}
      </Section>
      <DevicesSection
        devices={devices}
        directions={anyOn ? accountChoice() : null}
        saving={saving}
        onDirection={(id, direction) => void changeDirection(id, direction)}
      />
    </>
  );
}
