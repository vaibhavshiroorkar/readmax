// Account: the devices on this account, by name, with when each was last
// seen and its sync direction, which any device can set. Tap one to rename
// it, or its X to remove it. Devices not seen for 30 days sit under Older
// devices (the user, 2026-12-21: "I see too many devices in
// sync and cannot identify them").
import { useEffect, useState } from "react";
import { accessToken } from "../account/google";
import {
  readDevices,
  removeDevice,
  renameDevice,
  type DeviceRow,
} from "../sync/devices";
import { forgetDirection, type Directions } from "../sync/accountDirection";
import type { Direction } from "../sync/direction";
import * as drive from "../sync/drive";
import { deviceId, errorText, kindOf } from "../sync/sync";
import { Icon } from "../ui/Icon";
import { Section } from "./Section";
import { sinceText, useNow } from "./SyncControls";

export interface Devices {
  rows: DeviceRow[] | null;
  error: string | null;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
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
    rename: (id, name) => act((t) => renameDevice(t, id, name, drive)),
    remove: (id) =>
      act(async (t) => {
        await removeDevice(t, id, deviceId(), drive);
        await forgetDirection(t, id);
      }),
  };
}

/** Under a device that syncs one way: what stays where, and that going back
 *  to Both ways deletes nothing. */
const ONE_WAY: Record<Exclude<Direction, "both">, string> = {
  send: "Gets nothing from the others, deletes included. With Both ways, books deleted elsewhere come back everywhere.",
  receive:
    "Books added or deleted on this device stay on it. With Both ways, books added go out and deleted ones come back.",
};

interface DirectionProps {
  /** Null until a sync has read the account's rule. */
  directions: Directions | null;
  saving: boolean;
  onDirection: (id: string, direction: Direction) => void;
}

function DirectionChoice({
  row,
  directions,
  saving,
  onDirection,
}: DirectionProps & { row: DeviceRow }) {
  if (!directions) return null;
  const direction = directions[row.id] ?? "both";
  return (
    <div className="settings-device-direction">
      <select
        className="settings-direction"
        aria-label={`Sync direction of ${row.label}`}
        value={direction}
        disabled={saving}
        onChange={(e) =>
          onDirection(row.id, e.currentTarget.value as Direction)
        }
      >
        <option value="both">Both ways</option>
        <option value="send">Send only</option>
        <option value="receive">Get only</option>
      </select>
      {direction !== "both" && <small>{ONE_WAY[direction]}</small>}
    </div>
  );
}

function DeviceItem({
  row,
  now,
  devices,
  ...direction
}: DirectionProps & {
  row: DeviceRow;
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
        <small>{row.label === "This device" ? "" : seen}</small>
      </button>
      {!row.self && (
        <button
          className="icon-btn"
          aria-label={`Remove ${row.label}`}
          aria-expanded={confirm}
          onClick={() => setConfirm(!confirm)}
        >
          <Icon name="close" />
        </button>
      )}
      <DirectionChoice row={row} {...direction} />
      {confirm && (
        <div className="settings-device-edit" role="alert">
          <small>
            Remove {row.label}? This deletes its sync files, not your books. It
            comes back if it syncs again.
          </small>
          <button
            className="settings-link"
            onClick={() => void devices.remove(row.id)}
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
  ...direction
}: DirectionProps & { devices: Devices }) {
  const now = useNow();
  const { rows, error } = devices;
  if (!rows && !error) return null;
  const recent = rows?.filter((r) => !r.old) ?? [];
  const older = rows?.filter((r) => r.old) ?? [];
  const item = (row: DeviceRow) => (
    <DeviceItem
      key={row.id}
      row={row}
      now={now}
      devices={devices}
      {...direction}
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
      {rows?.length &&
      rows.every((r) => direction.directions?.[r.id] === "receive") ? (
        <p className="settings-item settings-warn" role="status">
          No device sends, so nothing new syncs. Set one to Both ways.
        </p>
      ) : null}
      {error && (
        <p className="settings-item settings-error" role="alert">
          {error}
        </p>
      )}
    </Section>
  );
}
