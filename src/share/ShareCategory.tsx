// Settings > Share my library (Windows): pick folders, turn sharing on, and
// show the address and code the phone types.
import { ActionRow, Button, Section } from "../settings/Section";
import { useEffect, useState } from "react";
import { type Folder, libraryFolders } from "../library/library";
import { Toggle } from "../ui/Toggle";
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
          <Toggle
            key={f.id}
            label={folderName(f.path)}
            on={status.folders.includes(f.id)}
            onChange={() => toggleFolder(f.id)}
          />
        ))}
      </Section>
      <Section title="Sharing">
        <Toggle
          label="Share with your phone"
          note="Read these books on it over home Wi-Fi"
          on={status.on}
          disabled={!status.on && status.folders.length === 0}
          onChange={(on) => void run(shareSet(on, status.folders), "switch")}
        />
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
            <div className="settings-actions">
              <Button onClick={() => void run(shareNewCode(), "new code")}>
                New code
              </Button>
            </div>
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
        <ActionRow
          label={status.devices === 1 ? "1 phone" : `${status.devices} phones`}
        >
          {status.devices > 0 && (
            <Button
              kind="danger"
              onClick={() => void run(shareForgetDevices(), "forget")}
            >
              Forget all
            </Button>
          )}
        </ActionRow>
      </Section>
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
