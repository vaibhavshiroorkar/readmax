// The devices on this account, as the Account page lists them. A device is
// known only by the random id in its file names (positions-<id>.json and
// the like), so each one also writes device-<id>.json with its model or PC
// name, and names.json holds the names the user gave. Removing a device
// deletes its files; it comes back if it syncs again.
import type { DeviceKind } from "./deviceFile";
import type { DriveFile } from "./drive";

const NAMES_FILE = "names.json";
const META_PREFIX = "device-";
/** Files one device writes and no other. */
const OWNED = /^(?:library|positions|places|settings|device)-([\w-]+)\.json$/;
const SENT_KEY = "readmax.sync.metaSent";

/** Devices not seen for this long sit under Older devices. */
export const OLD_AFTER_MS = 30 * 86_400_000;

/** A device that runs rewrites its name file this often, so that one that
 *  changes nothing is not taken for gone. */
const STILL_HERE_MS = 7 * 86_400_000;

/** Why a device's books are not in Drive yet. */
const HOLDS = ["wifi", "driveFull", "off", "error"] as const;
export type UploadHold = (typeof HOLDS)[number];

export interface UploadNote {
  /** Null: nothing holds them. */
  hold: UploadHold | null;
  /** The device also uploads with Readmax closed. */
  background: boolean;
}

export interface DeviceMeta {
  kind: DeviceKind;
  /** The phone's model or the PC's name; null when unknown. */
  name: string | null;
  /** A debug build or another app id: not the Readmax people install. */
  test: boolean;
  /** Left out by older versions and before the first book sync. */
  uploads?: UploadNote;
}

export interface DeviceRow {
  id: string;
  label: string;
  self: boolean;
  /** Unix ms of the device's newest file in Drive. */
  lastSeen: number;
  old: boolean;
}

type Store = {
  listAll(token: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
};
type RemovingStore = Store & {
  remove(token: string, id: string): Promise<void>;
};
type KindOf = (id: string) => DeviceKind | null;

export function ownerOf(name: string): string | null {
  return OWNED.exec(name)?.[1] ?? null;
}

export function buildMeta(meta: DeviceMeta): string {
  return JSON.stringify({ version: 1, ...meta });
}

function parseUploads(value: unknown): UploadNote | undefined {
  if (!value || typeof value !== "object") return undefined;
  const u = value as Record<string, unknown>;
  return {
    hold: HOLDS.find((h) => h === u.hold) ?? null,
    background: u.background === true,
  };
}

function parseMeta(text: string): DeviceMeta | null {
  const d = JSON.parse(text) as Partial<DeviceMeta> & { version?: unknown };
  if (d.version !== 1 || (d.kind !== "android" && d.kind !== "windows")) {
    console.warn("A device file this version cannot read; showing its id.");
    return null;
  }
  const uploads = parseUploads(d.uploads);
  return {
    kind: d.kind,
    name: typeof d.name === "string" && d.name.trim() ? d.name.trim() : null,
    test: d.test === true,
    ...(uploads && { uploads }),
  };
}

function parseNames(text: string): Record<string, string> {
  const d = JSON.parse(text) as { version?: unknown; names?: unknown };
  if (d.version !== 1 || !d.names || typeof d.names !== "object")
    throw new Error(
      "Cannot read the account's device names. Update Readmax to change them.",
    );
  return Object.fromEntries(
    Object.entries(d.names).filter(([, v]) => typeof v === "string"),
  ) as Record<string, string>;
}

/** The model in an Android WebView's user agent, or null where Chrome
 *  hides it ("K") or on a PC. */
export function androidModel(userAgent: string): string | null {
  const m = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?(?:;|\))/.exec(
    userAgent,
  );
  const model = m?.[1].trim();
  return model && model !== "K" ? model : null;
}

const KIND_NAMES: Record<DeviceKind, string> = {
  android: "Android",
  windows: "Windows",
};

function ownLabel(
  id: string,
  meta: DeviceMeta | undefined,
  kind: DeviceKind | null,
  self: boolean,
): string {
  if (meta?.name)
    return [meta.name, KIND_NAMES[meta.kind], meta.test && "test build"]
      .filter(Boolean)
      .join(", ");
  if (self) return "This device";
  const k = meta?.kind ?? kind;
  const base = k ? `${KIND_NAMES[k]} device` : "Unknown device";
  return `${base} ${id.slice(0, 4)}${meta?.test ? ", test build" : ""}`;
}

/** Unix ms of each device's newest file in Drive. */
export function lastSeenByDevice(files: DriveFile[]): Map<string, number> {
  const seen = new Map<string, number>();
  for (const f of files) {
    const id = ownerOf(f.name);
    if (id)
      seen.set(id, Math.max(seen.get(id) ?? 0, Date.parse(f.modifiedTime)));
  }
  return seen;
}

export function isOld(lastSeen: number, now: number): boolean {
  return now - lastSeen > OLD_AFTER_MS;
}

/** One row per device that has files in Drive, this device first, then
 *  the most recently seen. */
export function deviceRows(
  files: DriveFile[],
  metas: Record<string, DeviceMeta>,
  names: Record<string, string>,
  self: string,
  now: number,
  kindOf: KindOf,
): DeviceRow[] {
  const seen = lastSeenByDevice(files).set(self, now);
  return [...seen]
    .map(([id, lastSeen]) => ({
      id,
      label:
        names[id]?.trim() || ownLabel(id, metas[id], kindOf(id), id === self),
      self: id === self,
      lastSeen,
      old: id !== self && isOld(lastSeen, now),
    }))
    .sort(
      (a, b) =>
        Number(b.self) - Number(a.self) ||
        b.lastSeen - a.lastSeen ||
        a.id.localeCompare(b.id),
    );
}

async function readNames(
  token: string,
  files: DriveFile[],
  store: Pick<Store, "download">,
): Promise<{ file: DriveFile | undefined; names: Record<string, string> }> {
  const file = files.find((f) => f.name === NAMES_FILE);
  return {
    file,
    names: file ? parseNames(await store.download(token, file.id)) : {},
  };
}

/** What the named devices say about themselves, and the user's names. */
export async function readDeviceInfo(
  token: string,
  files: DriveFile[],
  ids: Iterable<string>,
  store: Pick<Store, "download">,
): Promise<{
  metas: Record<string, DeviceMeta>;
  names: Record<string, string>;
}> {
  const wanted = new Set(ids);
  const metas: Record<string, DeviceMeta> = {};
  const read = async (f: DriveFile) => {
    const id = ownerOf(f.name);
    if (!id || !f.name.startsWith(META_PREFIX) || !wanted.has(id)) return;
    const meta = parseMeta(await store.download(token, f.id));
    if (meta) metas[id] = meta;
  };
  const [{ names }] = await Promise.all([
    readNames(token, files, store),
    ...files.map(read),
  ]);
  return { metas, names };
}

export async function readDevices(
  token: string,
  self: string,
  now: number,
  kindOf: KindOf,
  store: Store,
): Promise<{ rows: DeviceRow[]; files: DriveFile[] }> {
  const files = await store.listAll(token);
  const { metas, names } = await readDeviceInfo(
    token,
    files,
    lastSeenByDevice(files).keys(),
    store,
  );
  return {
    rows: deviceRows(files, metas, names, self, now, kindOf),
    files,
  };
}

/** Writes this device's meta when Drive lacks it, it changed, or Drive's
 *  copy is a week old. */
export async function publishSelf(
  token: string,
  files: DriveFile[],
  self: string,
  meta: DeviceMeta,
  store: Store,
  storage: Pick<Storage, "getItem" | "setItem">,
  now = Date.now(),
): Promise<void> {
  const body = buildMeta(meta);
  const file = files.find((f) => f.name === `${META_PREFIX}${self}.json`);
  const fresh = file && now - Date.parse(file.modifiedTime) < STILL_HERE_MS;
  if (fresh && storage.getItem(SENT_KEY) === body) return;
  if (file) await store.update(token, file.id, body);
  else await store.create(token, `${META_PREFIX}${self}.json`, body);
  storage.setItem(SENT_KEY, body);
}

/** Sets the name every device shows for `id`; blank goes back to its own. */
export async function renameDevice(
  token: string,
  id: string,
  name: string | null,
  store: Store,
): Promise<void> {
  const files = await store.listAll(token);
  const { file, names } = await readNames(token, files, store);
  const next = { ...names };
  if (name?.trim()) next[id] = name.trim();
  else delete next[id];
  const body = JSON.stringify({ version: 1, names: next });
  if (file) await store.update(token, file.id, body);
  else await store.create(token, NAMES_FILE, body);
}

/** Deletes a device's files from the app-data folder. */
export async function removeDevice(
  token: string,
  id: string,
  self: string,
  main: string | null,
  store: RemovingStore,
): Promise<void> {
  if (id === self) throw new Error("This device cannot remove itself.");
  if (id === main)
    throw new Error("This is the main device. Choose Both ways first.");
  const files = await store.listAll(token);
  for (const f of files.filter((f) => ownerOf(f.name) === id))
    await store.remove(token, f.id);
  const { names } = await readNames(token, files, store);
  if (id in names) await renameDevice(token, id, null, store);
}
