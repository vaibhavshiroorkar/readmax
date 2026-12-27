// Sync for the whole app: when it runs, whether it is on, and what the
// Account page shows. One sync at a time; a request during a sync runs one
// more right after it, so a page turn made meanwhile is not left behind.
import { invoke } from "@tauri-apps/api/core";
import { accessToken } from "../account/google";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import type { DeviceKind, OwnPosition, SyncedPosition } from "./deviceFile";
import {
  clearAccountChoice,
  openAccount,
  type Account,
} from "./accountDirection";
import { androidModel, publishSelf, type DeviceMeta } from "./devices";
import * as drive from "./drive";
import { DriveError } from "./drive";
import { deviceKinds, syncOnce } from "./engine";
import { mergePlaces } from "../library/places";
import {
  getPlaces,
  onPlacesEdited,
  replacePlaces,
} from "../library/placesStore";
import {
  forgetDeletedMarks,
  marksSignal,
  marksState,
  saveMarks,
} from "../reader/marks/marksApi";
import { uploadNote } from "./books/uploadHold";
import { syncHeld } from "./hold";
import { readKeptOut } from "./keptOut";
import { syncMarks } from "./marksSync";
import { syncPlaces } from "./placesSync";
import { syncSettings, type SettingsDeps } from "./settingsSync";
import { movedTo } from "./switchAccount";
import {
  organizationChanges,
  organizationKnown,
  organizationSnapshot,
  type OrganizationState,
} from "./organization";
import { applyPrefs, prefsSnapshot } from "./prefs";
import { announceSynced, onSettingsChanged, touches } from "./signals";
import { reloadLook } from "../ui/look";

const DEVICE_KEY = "readmax.sync.device";
const OFF_KEY = "readmax.sync.off";
const LAST_KEY = "readmax.sync.lastSynced";
/** After a page turn, wait for the reader to settle before pushing: turns
 *  come every few seconds, and each push is about four Drive calls. */
const PUSH_DELAY_MS = 10_000;
/** After a settings or group change: soon, but after a burst of them (a
 *  slider dragged, several books moved) settles. */
const SETTINGS_DELAY_MS = 3_000;

export const SELF_KIND: DeviceKind = isAndroid ? "android" : "windows";

export interface SyncStatus {
  on: boolean;
  running: boolean;
  /** Unix ms of the last sync that finished, or null. */
  lastSynced: number | null;
  error: string | null;
  /** Another device moved the library to this account (switchAccount.ts):
   *  its email. Null when the account in use is still the library's. */
  movedTo: string | null;
}

export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

let status: SyncStatus = {
  // The web version has no account to sync with (src/web).
  on: !__WEB__ && localStorage.getItem(OFF_KEY) !== "1",
  running: false,
  lastSynced: Number(localStorage.getItem(LAST_KEY)) || null,
  error: null,
  movedTo: null,
};
const statusListeners = new Set<(s: SyncStatus) => void>();
const movedListeners = new Set<(hashes: string[]) => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l(status));
}

export function syncStatus(): SyncStatus {
  return status;
}

export function onSyncStatus(listener: (s: SyncStatus) => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/** Books whose place another device moved, as each sync finds them. */
export function onPlacesMoved(
  listener: (hashes: string[]) => void,
): () => void {
  movedListeners.add(listener);
  return () => {
    movedListeners.delete(listener);
  };
}

/** The kind of a device seen in Drive, for notices; null if never seen. */
export function kindOf(device: string): DeviceKind | null {
  return deviceKinds(localStorage)[device] ?? null;
}

/** A round is under way that the user asked for with sync off
 *  (oneRound.ts). Only the run itself may look at it: whatever starts a sync
 *  by itself goes by `status.on`. */
let onceOnly = false;

export function setSyncOn(on: boolean) {
  onceOnly = false;
  if (on) localStorage.removeItem(OFF_KEY);
  else localStorage.setItem(OFF_KEY, "1");
  setStatus({ on, error: null });
  if (on) void syncNow();
}

/** After a switch to another account (switchAccount.ts): nothing synced
 *  there yet, so sync now, on even if it was off: the user asked to move. */
export function accountSwitched() {
  clearAccountChoice();
  localStorage.removeItem(LAST_KEY);
  setStatus({ movedTo: null, lastSynced: null });
  setSyncOn(true);
}

/** With sync off, nothing tries again by itself. */
export const OFFLINE_ONCE = "Offline. Connect, then try again.";

/** What the Account page says when a sync fails. `once`: a round with sync
 *  off. */
export function errorText(e: unknown, once = false): string {
  if (e instanceof DriveError) {
    if (e.status === 401)
      return "Sign in again: Google ended Readmax's access.";
    if (e.reason === "storageQuotaExceeded")
      return "Your Google Drive is full, so your place cannot be saved there.";
  }
  // fetch rejects with a TypeError when there is no connection.
  if (e instanceof TypeError)
    return once
      ? OFFLINE_ONCE
      : "Offline. Readmax syncs when it is connected again.";
  return logFailure("SYNC failed", e);
}

const deps = {
  async ownPositions() {
    const own = await invoke<OwnPosition[]>("sync_own_positions");
    const apart = new Set(readKeptOut(localStorage).here.books);
    return own.filter((p) => !apart.has(p.hash));
  },
  apply: (positions: SyncedPosition[]) =>
    invoke<string[]>("sync_apply_positions", { positions }),
  kind: SELF_KIND,
  storage: localStorage,
};

/** The side menu's places, after page turns: the same Drive, one run. */
async function syncOwnPlaces(token: string, account: Account) {
  await syncPlaces({
    token,
    ...account,
    device: deviceId(),
    storage: localStorage,
    apply: (remote) => {
      const before = getPlaces();
      const merged = mergePlaces(before, ...remote);
      if (JSON.stringify(merged) !== JSON.stringify(before))
        replacePlaces(merged);
      return getPlaces();
    },
  });
}

/** Settings, groups, tags and book order (settingsSync.ts). */
export const localSettings: SettingsDeps = {
  async snapshot() {
    const state = await invoke<OrganizationState>("sync_library_state");
    return {
      snap: { ...prefsSnapshot(localStorage), ...organizationSnapshot(state) },
      known: organizationKnown(state),
      library: state.library,
    };
  },
  async apply(c) {
    applyPrefs(localStorage, c);
    const changes = organizationChanges(c);
    if (changes) await invoke("sync_apply_library", { changes });
  },
};

async function syncOwnSettings(token: string, account: Account) {
  const changed = await syncSettings({
    token,
    ...account,
    device: deviceId(),
    kind: SELF_KIND,
    storage: localStorage,
    settings: localSettings,
  });
  if (!changed.length) return;
  if (touches(changed, "look")) reloadLook();
  announceSynced(changed);
}

/** Bookmarks (marksSync.ts). */
async function syncOwnMarks(token: string, account: Account) {
  const changed = await syncMarks({
    token,
    ...account,
    device: deviceId(),
    storage: localStorage,
    state: marksState,
    apply: saveMarks,
    forgetDeleted: forgetDeletedMarks,
  });
  if (changed.length) announceSynced(changed.map(marksSignal));
}

/** How the Account page names this device on the others. */
async function selfMeta(): Promise<DeviceMeta> {
  const info = await invoke<{ name: string | null; test: boolean }>(
    "device_info",
  );
  return {
    kind: SELF_KIND,
    ...uploadNote(),
    name: isAndroid ? androidModel(navigator.userAgent) : info.name,
    test: info.test,
  };
}

let publishing: Promise<void> = Promise.resolve();

/** Writes this device's name file if it needs it. Progress and book sync
 *  both call this, so one at a time, or each could create the file. */
export function publishDevice(
  token: string,
  files: drive.DriveFile[],
): Promise<void> {
  const name = `device-${deviceId()}.json`;
  const publish = async () => {
    const listed = files.some((f) => f.name === name)
      ? files
      : await drive.listAll(token);
    const meta = await selfMeta();
    await publishSelf(token, listed, deviceId(), meta, drive, localStorage);
  };
  publishing = publishing.then(publish, publish);
  return publishing;
}

let running: Promise<void> | null = null;
let again = false;

async function runOnce() {
  setStatus({ running: true });
  try {
    const token = await accessToken();
    if (!token)
      return setStatus({ error: onceOnly ? "Sign in again to sync." : null });
    const account = await openAccount(token, deviceId());
    setStatus({ movedTo: await movedTo(token, account.files, drive) });
    if (!status.on && !onceOnly) return;
    const result = await syncOnce({
      ...deps,
      ...account,
      token: async () => token,
      device: deviceId(),
    });
    if (result.kind === "signedOut") return setStatus({ error: null });
    const now = Date.now();
    localStorage.setItem(LAST_KEY, String(now));
    setStatus({ lastSynced: now, error: null });
    if (result.moved.length) movedListeners.forEach((l) => l(result.moved));
    // Places after page turns: a place that fails to sync must not hold
    // back the reading positions, already in.
    await syncOwnPlaces(token, account);
    // Settings, groups and tags, then bookmarks: the same rule as places.
    await syncOwnSettings(token, account);
    await syncOwnMarks(token, account);
    await publishDevice(token, account.files);
  } catch (e) {
    setStatus({ error: errorText(e, onceOnly) });
  } finally {
    setStatus({ running: false });
  }
}

/** Waits for a run under way, also with sync turned off since. */
export function syncIdle(): Promise<void> {
  return running ?? Promise.resolve();
}

/** Pulls and pushes now. Resolves when done; never rejects. */
export function syncNow(): Promise<void> {
  return status.on ? run() : Promise.resolve();
}

/** One sync with sync off, which stays off (oneRound.ts). */
export function syncOnceNow(): Promise<void> {
  onceOnly = !status.on;
  return run();
}

function run(): Promise<void> {
  if (syncHeld()) return running ?? Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await runOnce();
    } while (again);
    running = null;
    onceOnly = false;
  })();
  return running;
}

const FRESH_PULL_MS = 10_000;

/** Before a book opens: sync, but wait at most `ms` so a slow network
 *  never holds the book back, and not at all right after a pull. */
export function syncBeforeOpen(ms = 3000, now = Date.now()): Promise<void> {
  const last = status.lastSynced;
  if (!running && last !== null && now - last < FRESH_PULL_MS)
    return Promise.resolve();
  return Promise.race([
    syncNow(),
    new Promise<void>((done) => window.setTimeout(done, ms)),
  ]);
}

let pushTimer: number | undefined;
/** How long the pending push was set to wait. */
let pushDelay = 0;

/** A place added, renamed or filled reaches the other devices soon. */
const PLACES_PUSH_MS = 3000;
onPlacesEdited(() => syncSoon(PLACES_PUSH_MS));

/** After a page turn: push once the reader has settled. A request that
 *  waits less (a place edited, a setting changed) keeps its own time. */
export function syncSoon(delay = PUSH_DELAY_MS) {
  // The sync reads everything when it runs, so the quicker push carries
  // the page turn too. A burst of one kind still settles: each resets it.
  if (pushTimer !== undefined && pushDelay < delay) return;
  window.clearTimeout(pushTimer);
  pushDelay = delay;
  pushTimer = window.setTimeout(() => {
    pushTimer = undefined;
    void syncNow();
  }, delay);
}

/** Pending page turns go out now, as the book closes or the app hides. */
export function flushSync() {
  if (pushTimer === undefined) return;
  window.clearTimeout(pushTimer);
  pushTimer = undefined;
  void syncNow();
}

onSettingsChanged(() => {
  if (status.on) syncSoon(SETTINGS_DELAY_MS);
});
