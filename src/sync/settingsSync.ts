// Settings, groups, tags and book order in the user's Drive: each device
// writes `settings-<device>.json`, its whole register map (registers.ts).
// A sync reads the other devices' files that changed, keeps the newest value
// per key, applies what differs here, and writes this device's file if it
// changed. Only its device writes a file, as with positions (engine.ts).
import type { DeviceKind } from "./deviceFile";
import {
  keepDirection,
  receives,
  sends,
  turnedFrom,
  type Direction,
} from "./direction";
import type { DriveFile } from "./drive";
import { deviceKinds, digest, KINDS_KEY } from "./engine";
import { joinedAt, settleKept, withoutKeys } from "./keptOut";
import { isOrganizationKey } from "./organization";
import {
  changes,
  merge,
  parseRegisters,
  revived,
  stamp,
  type Changes,
  type Known,
  type Registers,
  type Snapshot,
} from "./registers";
import {
  buildSettingsFile,
  parseSettingsFile,
  settingsDeviceOf,
  settingsFileName,
  SETTINGS_PREFIX,
  type SettingsFile,
} from "./settingsFile";

/** Where settings live on this device: prefs.ts and organization.ts. */
export interface SettingsDeps {
  snapshot(): Promise<{
    snap: Snapshot;
    known: Known;
    /** The library database's own id (Rust: Store::library_id). */
    library: string;
  }>;
  apply(c: Changes): Promise<void>;
}

export interface SettingsDrive {
  listFiles(token: string, prefix: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
}

export interface SettingsSyncDeps {
  token: string;
  drive: SettingsDrive;
  device: string;
  kind: DeviceKind;
  storage: Pick<Storage, "getItem" | "setItem">;
  settings: SettingsDeps;
  now?: () => number;
  /** Both ways when left out (direction.ts). */
  direction?: Direction;
}

const CACHE_KEY = "readmax.sync.settingsFiles";
export const REGISTERS_KEY = "readmax.sync.registers";
/** What this device held right after the last sync (registers.ts, stamp). */
export const SEEN_KEY = "readmax.sync.seen";
/** The id of the library database that SEEN_KEY describes. */
export const LIBRARY_KEY = "readmax.sync.library";
const PUSHED_KEY = "readmax.sync.settingsPushed";
const DIRECTION_KEY = "readmax.sync.settingsDirection";

function loadJson(storage: SettingsSyncDeps["storage"], key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** What this device held after the last sync. The library database can be
 *  lost while these notes stay. Its groups, tags and titles then differ
 *  without any edit, and a missing one would go out as a delete to every
 *  device. So in another database, what sync knows stands, and only a key it
 *  does not know, or knows as deleted, counts as new. An older copy put back
 *  has the same id unless the restore removes it. */
function loadSeen(
  storage: SettingsSyncDeps["storage"],
  prev: Registers | null,
  here: { snap: Snapshot; library: string },
): Snapshot | null {
  const seen = loadJson(storage, SEEN_KEY) as Snapshot | null;
  const library = storage.getItem(LIBRARY_KEY);
  // No id: the last sync was by 0.5.7 or older, which noted none.
  if (!seen || library === null || library === here.library) return seen;
  console.warn("SYNC another library database: its gaps are not deletes");
  const settings = Object.entries(seen).filter(
    ([key]) => !isOrganizationKey(key),
  );
  const held = Object.entries(here.snap).filter(
    ([key]) => isOrganizationKey(key) && (prev?.[key]?.v ?? null) !== null,
  );
  return Object.fromEntries([...settings, ...held]);
}

/** Downloads the other devices' files that changed since last time. */
async function pull(
  deps: SettingsSyncDeps,
  listed: DriveFile[],
): Promise<SettingsFile[]> {
  const { token, drive, storage, device } = deps;
  const raw = loadJson(storage, CACHE_KEY);
  const before = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    { modifiedTime: string; file: SettingsFile }
  >;
  const cache: typeof before = {};
  for (const f of listed) {
    const owner = settingsDeviceOf(f.name);
    if (!owner || owner === device) continue;
    const seen = before[f.id];
    if (seen && seen.modifiedTime === f.modifiedTime) {
      cache[f.id] = seen;
      continue;
    }
    try {
      const file = parseSettingsFile(await drive.download(token, f.id));
      cache[f.id] = { modifiedTime: f.modifiedTime, file };
    } catch (e) {
      // A file a newer Readmax wrote; the other devices still sync.
      console.warn(`SYNC skipped ${f.name}:`, e);
    }
  }
  storage.setItem(CACHE_KEY, JSON.stringify(cache));
  return Object.values(cache).map((c) => c.file);
}

function diffKeys(a: Snapshot, b: Snapshot): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter(
    (k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null),
  );
}

/** One settings sync. Returns the keys another device changed here. */
export async function syncSettings(deps: SettingsSyncDeps): Promise<string[]> {
  const { token, drive, storage, settings } = deps;
  const listed = await drive.listFiles(token, SETTINGS_PREFIX);
  const last = turnedFrom(storage, DIRECTION_KEY, deps.direction);
  const takes = receives(deps.direction);
  const pulled = takes || last ? await pull(deps, listed) : [];
  const others = takes ? pulled : [];

  if (others.length) {
    const kinds = deviceKinds(storage);
    for (const f of others) kinds[f.device] = f.kind;
    storage.setItem(KINDS_KEY, JSON.stringify(kinds));
  }

  const before = await settings.snapshot();
  const theirs = merge(
    {},
    others.map((f) => f.registers),
  );
  const kept = settleKept(storage, "keys", {
    here: (key) => key in before.snap,
    there: (key) => key in theirs && theirs[key].v !== null,
  });
  const taken = withoutKeys(theirs, kept.here, kept.there);
  const prevRaw = loadJson(storage, REGISTERS_KEY);
  const prev = prevRaw ? parseRegisters(prevRaw) : null;
  const seen = loadSeen(storage, prev, before);
  const now = (deps.now ?? Date.now)();
  // The first device to sync settings sets them; later ones join it.
  const firstAt = others.length ? 0 : now;
  const own = stamp(prev, seen, before.snap, now, before.known, firstAt);
  const merged = merge(own, [
    taken,
    revived(own, removedBy(others, joinedAt(storage))),
    last ? await unremoved(deps, listed, last, own, pulled) : {},
  ]);
  const c = changes(merged, before.snap, before.known);
  let after = before;
  if (Object.keys(c.set).length || c.remove.length) {
    await settings.apply(c);
    after = await settings.snapshot();
  }
  storage.setItem(REGISTERS_KEY, JSON.stringify(merged));
  storage.setItem(SEEN_KEY, JSON.stringify(after.snap));
  storage.setItem(LIBRARY_KEY, after.library);
  keepDirection(storage, DIRECTION_KEY, deps.direction);
  if (sends(deps.direction))
    await push(deps, listed, withoutKeys(merged, kept.here));
  return diffKeys(before.snap, after.snap);
}

/** Removals up to `at`, the join: made before the two sides met. */
function removedBy(files: SettingsFile[], at: number): Registers {
  if (!at) return {};
  return merge(
    {},
    files.map((f) =>
      Object.fromEntries(
        Object.entries(f.registers).filter(
          ([, r]) => r.v === null && r.at <= at,
        ),
      ),
    ),
  );
}

/** The groups and tags that a change of direction must not remove. */
async function unremoved(
  { token, drive, device }: SettingsSyncDeps,
  listed: DriveFile[],
  last: Direction,
  own: Registers,
  pulled: SettingsFile[],
): Promise<Registers> {
  const theirs = merge(
    {},
    pulled.map((f) => f.registers),
  );
  if (last === "send") return revived(own, theirs);
  if (last !== "receive") return {};
  // Its own file holds the removals it sent before it only got: those stand.
  const file = listed.find((f) => f.name === settingsFileName(device));
  const sent = file
    ? parseSettingsFile(await drive.download(token, file.id)).registers
    : {};
  const unsent = Object.entries(own).filter(([key]) => sent[key]?.v !== null);
  return revived(theirs, Object.fromEntries(unsent));
}

/** This device's register map, when it changed. */
async function push(
  deps: SettingsSyncDeps,
  listed: DriveFile[],
  merged: Registers,
) {
  const { token, drive, storage, device } = deps;
  const mine = settingsFileName(device);
  const ownFile = listed.find((f) => f.name === mine);
  const text = buildSettingsFile(device, deps.kind, merged);
  const sum = digest(text);
  if (ownFile && storage.getItem(PUSHED_KEY) === sum) {
    // Unchanged since the last push.
  } else if (ownFile) {
    await drive.update(token, ownFile.id, text);
  } else if (Object.keys(merged).length > 0) {
    await drive.create(token, mine, text);
  }
  storage.setItem(PUSHED_KEY, sum);
}
