// Places in the user's Drive: each device writes `places-<device>.json`,
// its whole list of places, deleted ones included. A sync reads the other
// devices' lists that changed, merges them (the newest copy of each place
// wins, src/library/places.ts), and writes this device's list if it
// changed. Only its device writes a file, as with positions (engine.ts).
import {
  mergePlaces,
  parsePlaces,
  revivedPlaces,
  type Place,
} from "../library/places";
import {
  keepDirection,
  receives,
  sends,
  turnedFrom,
  type Direction,
} from "./direction";
import type { DriveFile } from "./drive";
import { digest } from "./engine";

export interface PlacesDrive {
  listFiles(token: string, prefix: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
}

export interface PlacesSyncDeps {
  token: string;
  drive: PlacesDrive;
  device: string;
  storage: Pick<Storage, "getItem" | "setItem">;
  /** Merges the other devices' lists into this device's places; returns
   *  this device's places after that. */
  apply(remote: Place[][]): Place[];
  /** Both ways when left out (direction.ts). */
  direction?: Direction;
}

const PREFIX = "places-";
const CACHE_KEY = "readmax.sync.placeFiles";
const PUSHED_KEY = "readmax.sync.placesPushed";
const DIRECTION_KEY = "readmax.sync.placesDirection";

export const placesFileName = (device: string) => `${PREFIX}${device}.json`;

interface Cached {
  modifiedTime: string;
  places: Place[];
}

function loadCache(storage: PlacesSyncDeps["storage"]) {
  try {
    const value: unknown = JSON.parse(storage.getItem(CACHE_KEY) ?? "{}");
    return value && typeof value === "object"
      ? (value as Record<string, Cached>)
      : {};
  } catch {
    return {};
  }
}

/** Reads another device's list. Throws on a file a newer Readmax wrote. */
export function parsePlacesFile(text: string): Place[] {
  const data = JSON.parse(text) as { version?: unknown; places?: unknown };
  if (data.version !== 1)
    throw new Error(`places file version ${String(data.version)} is not 1`);
  return parsePlaces(data.places);
}

export async function syncPlaces(deps: PlacesSyncDeps): Promise<void> {
  const { token, drive, device } = deps;
  const listed = (await drive.listFiles(token, PREFIX)).filter(
    (f) => f.name.startsWith(PREFIX) && f.name.endsWith(".json"),
  );
  const mine = placesFileName(device);
  const last = turnedFrom(deps.storage, DIRECTION_KEY, deps.direction);
  const remote =
    receives(deps.direction) || last ? await pull(deps, listed, mine) : [];
  if (last) deps.apply([await undeleted(deps, listed, mine, last, remote)]);
  // Run even with nothing to take: it returns this device's own list.
  const own = deps.apply(receives(deps.direction) ? remote : []);
  keepDirection(deps.storage, DIRECTION_KEY, deps.direction);
  if (sends(deps.direction)) await push(deps, listed, mine, own);
}

/** The places that a change of direction must not delete. */
async function undeleted(
  { token, drive, apply }: PlacesSyncDeps,
  listed: DriveFile[],
  mine: string,
  last: Direction,
  remote: Place[][],
): Promise<Place[]> {
  const own = apply([]);
  const others = mergePlaces([], ...remote);
  if (last === "send") return revivedPlaces(own, others);
  if (last !== "receive") return [];
  // Its own file holds the deletes it sent before it only got: those stand.
  const file = listed.find((f) => f.name === mine);
  const sent = new Set(
    (file ? parsePlacesFile(await drive.download(token, file.id)) : [])
      .filter((p) => p.deleted)
      .map((p) => p.id),
  );
  return revivedPlaces(
    others,
    own.filter((p) => !sent.has(p.id)),
  );
}

/** The other devices' lists that changed since last time. */
async function pull(
  deps: PlacesSyncDeps,
  listed: DriveFile[],
  mine: string,
): Promise<Place[][]> {
  const { token, drive, storage } = deps;
  const before = loadCache(storage);
  const cache: Record<string, Cached> = {};
  for (const f of listed) {
    if (f.name === mine) continue;
    const seen = before[f.id];
    if (seen && seen.modifiedTime === f.modifiedTime) {
      cache[f.id] = seen;
      continue;
    }
    try {
      const places = parsePlacesFile(await drive.download(token, f.id));
      cache[f.id] = { modifiedTime: f.modifiedTime, places };
    } catch (e) {
      console.warn(`SYNC skipped ${f.name}:`, e);
    }
  }
  storage.setItem(CACHE_KEY, JSON.stringify(cache));
  return Object.values(cache).map((c) => c.places);
}

/** This device's list, when it changed. */
async function push(
  deps: PlacesSyncDeps,
  listed: DriveFile[],
  mine: string,
  own: Place[],
) {
  const { token, drive, device, storage } = deps;
  const ownFile = listed.find((f) => f.name === mine);
  const text = JSON.stringify({ version: 1, device, places: own });
  const sum = digest(text);
  if (ownFile && storage.getItem(PUSHED_KEY) === sum) return;
  if (ownFile) await drive.update(token, ownFile.id, text);
  else if (own.length > 0) await drive.create(token, mine, text);
  else return;
  storage.setItem(PUSHED_KEY, sum);
}
