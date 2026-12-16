// Account, signed in: whether this device syncs, and how the last sync went.
import { useEffect, useState } from "react";
import { setSyncOn, syncNow } from "../sync/sync";
import { useSyncStatus } from "../sync/useSync";

/** "just now", "5 minutes ago", "3 hours ago", or a date for older. */
export function sinceText(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `on ${new Date(then).toLocaleDateString()}`;
}

/** Re-renders each minute, so "2 minutes ago" stays true. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function SyncControls() {
  const status = useSyncStatus();
  const now = useNow();
  const last = status.lastSynced
    ? `Last synced ${sinceText(status.lastSynced, now)}.`
    : "Not synced yet.";
  return (
    <div className="settings-sync">
      <p className="sheet-label">Sync your place in each book</p>
      <div className="seg">
        {(
          [
            [true, "On"],
            [false, "Off"],
          ] as const
        ).map(([on, label]) => (
          <button
            key={label}
            aria-pressed={status.on === on}
            onClick={() => setSyncOn(on)}
          >
            {label}
          </button>
        ))}
      </div>
      {status.on ? (
        <>
          <p className="settings-note" role="status">
            {status.running ? "Syncing..." : last}
          </p>
          {status.error && (
            <p className="settings-error" role="alert">
              {status.error}
            </p>
          )}
          <button
            className="settings-link"
            disabled={status.running}
            onClick={() => void syncNow()}
          >
            Sync now
          </button>
        </>
      ) : (
        <p className="settings-note">
          Your place stays on this device. Turn sync on to pick up on your other
          devices where you left off.
        </p>
      )}
      <p className="settings-note">
        Readmax keeps your places in a hidden folder in your own Google Drive
        that only Readmax can read.
      </p>
    </div>
  );
}
