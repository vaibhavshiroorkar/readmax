// One sync: read the other devices' files that changed, apply what is
// newer, then publish this device's own page turns if they changed. Takes
// its I/O as arguments so tests can run it against fakes (engine.test.ts).
import {
  buildDeviceFile,
  deviceOf,
  fileName,
  newestPositions,
  parseDeviceFile,
  type DeviceFile,
  type DeviceKind,
  type OwnPosition,
  type SyncedPosition,
} from "./deviceFile";
import { receives, sends, type Direction } from "./direction";
import type { DriveFile } from "./drive";

export interface Drive {
  listFiles(token: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
}

export interface SyncDeps {
  token(): Promise<string | null>;
  drive: Drive;
  ownPositions(): Promise<OwnPosition[]>;
  /** Returns the hashes of the books whose place moved. */
  apply(positions: SyncedPosition[]): Promise<string[]>;
  device: string;
  kind: DeviceKind;
  storage: Pick<Storage, "getItem" | "setItem">;
  /** Both ways when left out (direction.ts). */
  direction?: Direction;
}

interface Cached {
  modifiedTime: string;
  file: DeviceFile;
}

export type SyncResult =
  { kind: "signedOut" } | { kind: "done"; moved: string[] };

const CACHE_KEY = "readmax.sync.files";
const PUSHED_KEY = "readmax.sync.pushed";
export const KINDS_KEY = "readmax.sync.kinds";

/** Each device seen in Drive, phone or PC, for the reader's notices. */
export function deviceKinds(
  storage: Pick<Storage, "getItem">,
): Record<string, DeviceKind> {
  try {
    const kinds: unknown = JSON.parse(storage.getItem(KINDS_KEY) ?? "{}");
    return kinds && typeof kinds === "object"
      ? (kinds as Record<string, DeviceKind>)
      : {};
  } catch {
    return {};
  }
}

function loadCache(storage: SyncDeps["storage"]): Record<string, Cached> {
  try {
    const value: unknown = JSON.parse(storage.getItem(CACHE_KEY) ?? "{}");
    return value && typeof value === "object"
      ? (value as Record<string, Cached>)
      : {};
  } catch {
    return {};
  }
}

/** FNV-1a: tells whether this device's file changed since the last push
 *  without keeping a second copy of it. */
export function digest(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}

export async function syncOnce(deps: SyncDeps): Promise<SyncResult> {
  const token = await deps.token();
  if (!token) return { kind: "signedOut" };
  const listed = await deps.drive.listFiles(token);
  const mine = fileName(deps.device);
  const moved = receives(deps.direction)
    ? await pull(deps, token, listed, mine)
    : [];
  if (sends(deps.direction)) await push(deps, token, listed, mine);
  return { kind: "done", moved };
}

/** The other devices' files that changed, applied here. Returns the
 *  hashes of the books whose place moved. */
async function pull(
  deps: SyncDeps,
  token: string,
  listed: DriveFile[],
  mine: string,
): Promise<string[]> {
  const { drive, device, storage } = deps;
  // Download only the files that changed since the last sync. Books
  // added later still get their place from the cache on the next sync.
  const before = loadCache(storage);
  const cache: Record<string, Cached> = {};
  for (const f of listed) {
    const owner = deviceOf(f.name);
    if (!owner || f.name === mine) continue;
    const seen = before[f.id];
    if (seen && seen.modifiedTime === f.modifiedTime) {
      cache[f.id] = seen;
      continue;
    }
    try {
      const file = parseDeviceFile(await drive.download(token, f.id));
      cache[f.id] = { modifiedTime: f.modifiedTime, file };
    } catch (e) {
      // A file a newer Readmax wrote; the other devices still sync.
      console.warn(`SYNC skipped ${f.name}:`, e);
    }
  }
  storage.setItem(CACHE_KEY, JSON.stringify(cache));
  const files = Object.values(cache).map((c) => c.file);
  // Before applying: a book opening while the push below still runs must
  // already be able to name the device that moved it.
  const kinds = { ...deviceKinds(storage) };
  for (const f of files) kinds[f.device] = f.kind;
  storage.setItem(KINDS_KEY, JSON.stringify(kinds));
  return deps.apply(newestPositions(files, device));
}

/** This device's own page turns, when they changed. */
async function push(
  deps: SyncDeps,
  token: string,
  listed: DriveFile[],
  mine: string,
) {
  const { drive, device, storage } = deps;
  const own = await deps.ownPositions();
  const ownFile = listed.find((f) => f.name === mine);
  const text = buildDeviceFile(device, deps.kind, own);
  const sum = digest(text);
  if (ownFile && storage.getItem(PUSHED_KEY) === sum) {
    // Unchanged since the last push.
  } else if (ownFile) {
    await drive.update(token, ownFile.id, text);
  } else if (own.length > 0) {
    await drive.create(token, mine, text);
  }
  if (ownFile || own.length > 0) storage.setItem(PUSHED_KEY, sum);
}
