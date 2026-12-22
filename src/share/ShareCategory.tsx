// Settings > Share my library (Windows): pick folders, turn sharing on, and
// show the address and code the phone types.
import { Section } from "../settings/Section";
import { useEffect, useState } from "react";
import { type Folder, libraryFolders } from "../library/library";
import { logFailure } from "../util/log";
import "./share.css";
import {
  type ShareStatus,
  shareForgetDevices,
  shareNewCode,
  shareSet,
  shareStatus,
} from "./api";

const folderName = (path: string) =>
  path
    .replace(/[\\/]+$/, "")
    .split(/[\\/]/)
    .pop() ?? path;

export function ShareCategory() {
  const [status, setStatus] = useState<ShareStatus | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState<string | null>(null);

  const run = (job: Promise<ShareStatus>, what: string) =>
    job.then(
      (s) => {
        setStatus(s);
        setError(null);
      },
      (e: unknown) => setError(logFailure(`SHARE ${what} failed`, e)),
    );

  useEffect(() => {
    void run(shareStatus(), "status");
    libraryFolders().then(setFolders, (e: unknown) =>
      setError(logFailure("SHARE folders failed", e)),
    );
  }, []);

  if (!status) return error ? <p className="settings-error">{error}</p> : null;

  const toggleFolder = (id: number) => {
    const next = status.folders.includes(id)
      ? status.folders.filter((f) => f !== id)
      : [...status.folders, id];
    void run(shareSet(status.on, next), "folders");
  };

  return (
    <>
      <Section title="Folders to share">
        {folders.length === 0 && (
          <p className="settings-item">Add a library folder first.</p>
        )}
        {folders.map((f) => (
          <label key={f.id} className="share-folder">
            <input
              type="checkbox"
              checked={status.folders.includes(f.id)}
              onChange={() => toggleFolder(f.id)}
            />
            {folderName(f.path)}
          </label>
        ))}
      </Section>
      <Section title="Sharing">
        <p className="sheet-label">
          Read these books on your phone over home Wi-Fi
        </p>
        <div className="seg">
          {(
            [
              [false, "Off"],
              [true, "On"],
            ] as const
          ).map(([on, label]) => (
            <button
              key={label}
              aria-pressed={status.on === on}
              disabled={on && status.folders.length === 0}
              onClick={() => void run(shareSet(on, status.folders), "switch")}
            >
              {label}
            </button>
          ))}
        </div>
        {status.on && (
          <>
            <p className="settings-note">
              On the phone, open Internet, Catalogs, then Pair with a PC, and
              type:
            </p>
            <p className="share-code">
              <span>{status.address ?? "No network found"}</span>
              <span>{status.code ? status.code : "Code used"}</span>
            </p>
            <button
              className="settings-link"
              onClick={() => void run(shareNewCode(), "new code")}
            >
              New code
            </button>
            <p className="settings-note">
              The phone then shows {status.fingerprint}. If it shows something
              else, another device answered: turn sharing off.
            </p>
            <p className="settings-note">
              If Windows asks, allow Readmax on private networks.
            </p>
          </>
        )}
      </Section>
      <Section title="Paired phones">
        <div className="settings-item">
          <p>{status.devices === 1 ? "1 phone" : `${status.devices} phones`}</p>
          {status.devices > 0 && (
            <button
              className="settings-link"
              onClick={() => void run(shareForgetDevices(), "forget")}
            >
              Forget all phones
            </button>
          )}
        </div>
      </Section>
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
