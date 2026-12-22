// Moving the library to another Google account
// (docs/superpowers/specs/2026-12-22-switch-account-design.md). The new
// account is held apart until the user goes on; until then neither Drive is
// written. This device's own files and books reach the new account through
// its normal sync afterwards; the other devices' small files are copied
// here, so a device that never switches still has its places and settings
// in the new account.
import { directionsOf, readRule } from "./accountDirection";
import type { Direction } from "./direction";
import type { DriveFile } from "./drive";

export const MOVED_FILE = "moved.json";
const RULE_FILE = "direction.json";

/** Files one device writes, holding its part of the library. */
const LIBRARY_FILE = /^(?:library|positions|places|settings)-([\w-]+)\.json$/;
/** Every file one device writes, its name file included (devices.ts). */
const DEVICE_FILE =
  /^(?:library|positions|places|settings|device)-([\w-]+)\.json$/;
/** Files the whole account shares: device names and sync directions. */
const ACCOUNT_FILES = new Set(["names.json", RULE_FILE]);

/** Caches that name files or folders in one account's Drive, or say what
 *  was last sent there. The settings registers and what this device last
 *  held stay: their change times are what lets the new account's merge
 *  tell which change is newest. */
export const ACCOUNT_CACHE_KEYS = [
  "readmax.sync.files",
  "readmax.sync.pushed",
  "readmax.sync.lastSynced",
  "readmax.sync.settingsFiles",
  "readmax.sync.settingsPushed",
  "readmax.sync.placeFiles",
  "readmax.sync.placesPushed",
  "readmax.sync.metaSent",
  "readmax.sync.remoteSeen",
  "readmax.books.folder",
  "readmax.books.seen",
  "readmax.books.seenFolder",
  "readmax.books.pushed",
  "readmax.books.lists",
  "readmax.books.lastSynced",
];

export function forgetAccountCaches(storage: Pick<Storage, "removeItem">) {
  for (const key of ACCOUNT_CACHE_KEYS) storage.removeItem(key);
}

/** What to copy from the old account: the other devices' files and the
 *  account's own. This device writes its files fresh on its next sync. */
export function carryFiles(files: DriveFile[], self: string): DriveFile[] {
  return files.filter((f) => {
    if (ACCOUNT_FILES.has(f.name)) return true;
    const owner = DEVICE_FILE.exec(f.name)?.[1];
    return owner !== undefined && owner !== self;
  });
}

/** The devices that keep a library in an account's listing. */
export function libraryDevices(files: DriveFile[]): string[] {
  const devices = new Set<string>();
  for (const f of files) {
    const owner = LIBRARY_FILE.exec(f.name)?.[1];
    if (owner) devices.add(owner);
  }
  return [...devices];
}

export interface Moved {
  to: string;
  at: number;
}

export function parseMoved(text: string): Moved | null {
  try {
    const data = JSON.parse(text) as Partial<Moved> & { version?: unknown };
    if (data?.version === 1 && typeof data.to === "string" && data.to)
      return { to: data.to, at: typeof data.at === "number" ? data.at : 0 };
  } catch {
    // Not ours to read: no marker.
  }
  return null;
}

export interface Store {
  listAll(token: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
  remove(token: string, id: string): Promise<void>;
}

/** Where the library moved, if a device left a marker in this listing. */
export async function movedTo(
  token: string,
  files: DriveFile[],
  store: Pick<Store, "download">,
): Promise<string | null> {
  const marker = files.find((f) => f.name === MOVED_FILE);
  if (!marker) return null;
  return parseMoved(await store.download(token, marker.id))?.to ?? null;
}

async function put(
  token: string,
  files: DriveFile[],
  name: string,
  body: string,
  store: Store,
) {
  const current = files.find((f) => f.name === name);
  if (current) await store.update(token, current.id, body);
  else await store.create(token, name, body);
}

async function removeMarkers(token: string, store: Store) {
  for (const f of await store.listAll(token))
    if (f.name === MOVED_FILE) await store.remove(token, f.id);
}

/** How `device` syncs under an account's rule. */
async function directionIn(
  token: string,
  files: DriveFile[],
  device: string,
  store: Store,
): Promise<Direction> {
  const rule = await readRule(token, files, store);
  return directionsOf(rule, [device])[device] ?? "both";
}

export interface SwitchDeps {
  store: Store;
  device: string;
  storage: Pick<Storage, "removeItem">;
  now(): number;
  /** The account in use now; null when signed out. */
  oldToken(): Promise<string | null>;
  whoAmI(token: string): Promise<string | null>;
  /** Shows the account picker and signs the chosen account in, held
   *  apart: the old one (`from`, its email) stays in use. Returns the new
   *  access token. */
  begin(from: string | null): Promise<string>;
  /** Makes the held account the one in use and lets the old one go. */
  commit(): Promise<void>;
  /** Drops the held account; the old one stays in use. */
  cancel(): Promise<void>;
  /** The new account keeps a library from `devices` devices: go on? */
  confirmMerge(email: string, devices: number): Promise<boolean>;
}

export type SwitchResult =
  | { kind: "switched"; from: string | null; to: string; merged: boolean }
  | { kind: "same" }
  | { kind: "cancelled" }
  | { kind: "signedOut" };

const sameEmail = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

export async function switchAccount(deps: SwitchDeps): Promise<SwitchResult> {
  const { store } = deps;
  const oldToken = await deps.oldToken();
  if (!oldToken) return { kind: "signedOut" };
  const from = await deps.whoAmI(oldToken);
  const oldFiles = await store.listAll(oldToken);
  const carry = await Promise.all(
    carryFiles(oldFiles, deps.device).map(async (f) => ({
      name: f.name,
      body: await store.download(oldToken, f.id),
    })),
  );

  const oldMarker = oldFiles.find((f) => f.name === MOVED_FILE);
  const markerBefore = oldMarker
    ? await store.download(oldToken, oldMarker.id)
    : null;
  const before = await directionIn(oldToken, oldFiles, deps.device, store);

  const newToken = await deps.begin(from);
  let marked = false;
  try {
    const to = await deps.whoAmI(newToken);
    if (!to) throw new Error("Google did not say which account was chosen.");
    if (sameEmail(from, to)) {
      await deps.cancel();
      return { kind: "same" };
    }
    const newFiles = await store.listAll(newToken);
    const there = await directionIn(newToken, newFiles, deps.device, store);
    // Joining as a receiver would leave this library behind (direction.ts).
    if (there === "receive")
      throw new Error(
        `This device is set to Get only in ${to}. On a device signed in there, set it to Both ways under Devices, then switch.`,
      );
    const devices = libraryDevices(newFiles);
    const merged = devices.length > 0;
    if (merged && !(await deps.confirmMerge(to, devices.length))) {
      await deps.cancel();
      return { kind: "cancelled" };
    }

    marked = true;
    const marker = JSON.stringify({ version: 1, to, at: deps.now() });
    await put(oldToken, oldFiles, MOVED_FILE, marker, store);
    const taken = new Set(newFiles.map((f) => f.name));
    // The old rule moves only to an empty account, and only when it lets
    // this device send its library there.
    if (merged || before === "receive") taken.add(RULE_FILE);
    for (const f of carry)
      if (!taken.has(f.name)) await store.create(newToken, f.name, f.body);
    await removeMarkers(newToken, store);

    await deps.commit();
    forgetAccountCaches(deps.storage);
    return { kind: "switched", from, to, merged };
  } catch (e) {
    // The old account stays in use: take back the pointer away from it.
    if (marked) {
      const undo =
        markerBefore === null
          ? removeMarkers(oldToken, store)
          : put(oldToken, oldFiles, MOVED_FILE, markerBefore, store);
      await undo.catch((err: unknown) =>
        console.warn("SWITCH could not undo the moved marker:", err),
      );
    }
    await deps
      .cancel()
      .catch((err: unknown) =>
        console.warn("SWITCH could not drop the new account:", err),
      );
    throw e;
  }
}
