// Places in the user's Drive: each device writes `places-<device>.json`,
// its whole list of places, deleted ones included. A sync reads the other
// devices' lists that changed, merges them (the newest copy of each place
// wins, src/library/places.ts), and writes this device's list if it
// changed. Only its device writes a file, as with positions (engine.ts).
import { parsePlaces, type Place } from "../library/places";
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
}

const PREFIX = "places-";
const CACHE_KEY = "readmax.sync.placeFiles";
const PUSHED_KEY = "readmax.sync.placesPushed";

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
  const { token, drive, device, storage } = deps;
  const listed = (await drive.listFiles(token, PREFIX)).filter(
    (f) => f.name.startsWith(PREFIX) && f.name.endsWith(".json"),
  );
  const mine = placesFileName(device);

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
  const own = deps.apply(Object.values(cache).map((c) => c.places));

  const ownFile = listed.find((f) => f.name === mine);
  const text = JSON.stringify({ version: 1, device, places: own });
  const sum = digest(text);
  if (ownFile && storage.getItem(PUSHED_KEY) === sum) return;
  if (ownFile) await drive.update(token, ownFile.id, text);
  else if (own.length > 0) await drive.create(token, mine, text);
  else return;
  storage.setItem(PUSHED_KEY, sum);
}
