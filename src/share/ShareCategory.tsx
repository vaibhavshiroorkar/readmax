// Settings > Share my library (Windows): pick folders, turn sharing on, and
// show the address and code the phone types.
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
      <p className="settings-note">
        Read the books in these folders on your phone, over your home Wi-Fi.
        Only the folders you tick are shared, and only while this is on.
      </p>
      <p className="sheet-label">Folders to share</p>
      {folders.length === 0 && (
        <p className="settings-note">Add a library folder first.</p>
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
      <p className="sheet-label">Sharing</p>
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
            On the phone, open Online library, then Pair with a PC, and type:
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
            Windows may ask to let Readmax use the network. Allow it on private
            networks, or the phone can't connect.
          </p>
        </>
      )}
      <p className="sheet-label">Paired phones: {status.devices}</p>
      {status.devices > 0 && (
        <button
          className="settings-link"
          onClick={() => void run(shareForgetDevices(), "forget")}
        >
          Forget all phones
        </button>
      )}
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
