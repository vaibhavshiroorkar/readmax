// Account: the devices on this account, by name, with when each was last
// seen and its sync direction. A device opens to change its direction, which
// any device can set, to rename it or to remove it. Devices not seen for 30 days sit under Older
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
import { Button, Expand, Section } from "./Section";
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

const DIRECTIONS: readonly [Direction, string][] = [
  ["both", "Both ways"],
  ["send", "Send only"],
  ["receive", "Get only"],
];

function DirectionChoice({
  row,
  directions,
  saving,
  onDirection,
}: DirectionProps & { row: DeviceRow }) {
  if (!directions) return null;
  const direction = directions[row.id] ?? "both";
  return (
    <>
      <p className="sheet-label">Sync direction</p>
      <div
        className="seg"
        role="group"
        aria-label={`Sync direction of ${row.label}`}
      >
        {DIRECTIONS.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={value === direction}
            disabled={saving}
            onClick={() => value !== direction && onDirection(row.id, value)}
          >
            {label}
          </button>
        ))}
      </div>
      {direction !== "both" && (
        <p className="settings-note">{ONE_WAY[direction]}</p>
      )}
    </>
  );
}

function NameField({ row, devices }: { row: DeviceRow; devices: Devices }) {
  const [name, setName] = useState(
    row.label === "This device" ? "" : row.label,
  );
  return (
    <>
      <p className="sheet-label">Name</p>
      <div className="settings-device-name">
        <input
          aria-label={`Name of ${row.label}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button onClick={() => void devices.rename(row.id, name)}>Save</Button>
      </div>
    </>
  );
}

function RemoveDevice({ row, devices }: { row: DeviceRow; devices: Devices }) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <div className="settings-item">
        <Button
          kind="danger"
          aria-label={`Remove ${row.label}`}
          onClick={() => setConfirm(true)}
        >
          Remove device
        </Button>
      </div>
    );
  return (
    <div className="settings-item" role="alert">
      <small>
        Remove {row.label}? This deletes its sync files, not your books. It
        comes back if it syncs again.
      </small>
      <div className="settings-actions">
        <Button kind="danger" onClick={() => void devices.remove(row.id)}>
          Remove
        </Button>
        <Button onClick={() => setConfirm(false)}>Cancel</Button>
      </div>
    </div>
  );
}

/** "This device, both ways". The direction is left out until it is known. */
function deviceHint(
  row: DeviceRow,
  directions: Directions | null,
  now: number,
): string {
  const way = DIRECTIONS.find(([d]) => d === (directions?.[row.id] ?? "both"));
  const parts = [
    row.self ? "This device" : `Seen ${sinceText(row.lastSeen, now)}`,
    directions && way![1].toLowerCase(),
  ];
  return parts.filter((p) => p && p !== row.label).join(", ");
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
  return (
    <Expand label={row.label} hint={deviceHint(row, direction.directions, now)}>
      <DirectionChoice row={row} {...direction} />
      {/* A new name, from here or another device, starts the field again. */}
      <NameField key={row.label} row={row} devices={devices} />
      {!row.self && <RemoveDevice row={row} devices={devices} />}
    </Expand>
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
        <Expand
          label={`Older devices (${older.length})`}
          hint="Not seen for 30 days"
        >
          {older.map(item)}
        </Expand>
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
