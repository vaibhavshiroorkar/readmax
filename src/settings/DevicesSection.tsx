// Account: the devices on this account, by name, with when each was last
// seen. Tap one to rename it, or its X to remove it. Devices not seen for 30 days sit
// under Older devices (the user, 2026-12-21: "I see too many devices in
// sync and cannot identify them").
import { useEffect, useState } from "react";
import { accessToken } from "../account/google";
import {
  readDevices,
  removeDevice,
  renameDevice,
  type DeviceRow,
} from "../sync/devices";
import * as drive from "../sync/drive";
import { deviceId, errorText, kindOf } from "../sync/sync";
import { Icon } from "../ui/Icon";
import { Section } from "./Section";
import { sinceText, useNow } from "./SyncControls";

export interface Devices {
  rows: DeviceRow[] | null;
  error: string | null;
  labelOf: (id: string) => string;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string, main: string | null) => Promise<void>;
}

async function token(): Promise<string> {
  const t = await accessToken();
  if (!t) throw new Error("Sign in to see your devices.");
  return t;
}

async function fetchRows(): Promise<DeviceRow[]> {
  const read = await readDevices(
    await token(),
    deviceId(),
    Date.now(),
    kindOf,
    drive,
  );
  return read.rows;
}

/** The account's devices, read again after each sync and each change. */
export function useDevices(lastSynced: number | null): Devices {
  const [rows, setRows] = useState<DeviceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    let live = true;
    fetchRows().then(
      (r) => {
        if (!live) return;
        setRows(r);
        setError(null);
      },
      (e: unknown) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [lastSynced, changes]);
  const act = async (change: (t: string) => Promise<void>) => {
    try {
      await change(await token());
      setChanges((n) => n + 1);
    } catch (e) {
      setError(errorText(e));
    }
  };
  return {
    rows,
    error,
    labelOf: (id) => {
      const row = rows?.find((r) => r.id === id);
      if (!row) return `device ${id.slice(0, 4)}`;
      if (!row.self) return row.label;
      if (row.label === "This device") return "this device";
      return `${row.label} (this device)`;
    },
    rename: (id, name) => act((t) => renameDevice(t, id, name, drive)),
    remove: (id, main) =>
      act((t) => removeDevice(t, id, deviceId(), main, drive)),
  };
}

function DeviceItem({
  row,
  main,
  now,
  devices,
}: {
  row: DeviceRow;
  main: string | null;
  now: number;
  devices: Devices;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const seen = row.self
    ? "This device"
    : `Seen ${sinceText(row.lastSeen, now)}`;
  return (
    <div className="settings-item settings-device">
      <button
        className="settings-device-row"
        aria-expanded={editing}
        onClick={() => {
          setName(row.label === "This device" ? "" : row.label);
          setEditing(!editing);
        }}
      >
        {row.label}
        <small>
          {row.label === "This device" ? "" : seen}
          {row.id === main && " - main device"}
        </small>
      </button>
      {!row.self && row.id !== main && (
        <button
          className="icon-btn"
          aria-label={`Remove ${row.label}`}
          aria-expanded={confirm}
          onClick={() => setConfirm(!confirm)}
        >
          <Icon name="close" />
        </button>
      )}
      {confirm && (
        <div className="settings-device-edit" role="alert">
          <small>
            Remove {row.label}? This deletes its sync files, not your books. It
            comes back if it syncs again.
          </small>
          <button
            className="settings-link"
            onClick={() => void devices.remove(row.id, main)}
          >
            Remove
          </button>
          <button className="settings-link" onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </div>
      )}
      {editing && (
        <div className="settings-device-edit">
          <input
            aria-label="Device name"
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="settings-link"
            onClick={() =>
              void devices.rename(row.id, name).then(() => setEditing(false))
            }
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

export function DevicesSection({
  devices,
  main,
}: {
  devices: Devices;
  main: string | null;
}) {
  const now = useNow();
  const { rows, error } = devices;
  if (!rows && !error) return null;
  const recent = rows?.filter((r) => !r.old) ?? [];
  const older = rows?.filter((r) => r.old) ?? [];
  const item = (row: DeviceRow) => (
    <DeviceItem
      key={row.id}
      row={row}
      main={main}
      now={now}
      devices={devices}
    />
  );
  return (
    <Section title="Devices">
      {recent.map(item)}
      {older.length > 0 && (
        <details className="settings-item settings-devices-older">
          <summary>Older devices ({older.length})</summary>
          {older.map(item)}
        </details>
      )}
      {error && (
        <p className="settings-item settings-error" role="alert">
          {error}
        </p>
      )}
    </Section>
  );
}
