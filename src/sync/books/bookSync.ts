// Book sync for the whole app: whether it is on, one run at a time, and what
// the Account page shows. Book transfers run apart from position sync so a
// long upload never holds a page turn back.
import { invoke } from "@tauri-apps/api/core";
import { accessToken } from "../../account/google";
import { isAndroid } from "../../ui/platform";
import { logFailure } from "../../util/log";
import { DriveError, type DriveFile } from "../drive";
import { openAccount, type Account } from "../accountDirection";
import { keepDirection, sends, turnedFrom } from "../direction";
import { digest } from "../engine";
import { syncHeld } from "../hold";
import { lastSeenByDevice, readDeviceInfo } from "../devices";
import { deviceId, kindOf, OFFLINE_ONCE, publishDevice } from "../sync";
import { freeSpace, listBooks, readmaxFolders, trash } from "./driveBooks";
import {
  buildLibraryFile,
  libraryDeviceOf,
  libraryFileName,
  newestEntries,
  parseLibraryFile,
  type LibraryEntry,
} from "./libraryFile";
import { readKeptOut, settleKept } from "../keptOut";
import {
  planBookSync,
  type DriveBook,
  type LocalBook,
  type LocalDeleted,
} from "./plan";
import {
  HELD_KEY,
  heldCopies,
  heldDeletes,
  isHeld,
  keptBooks,
  ORIGINS_KEY,
  type Held,
} from "./turn";
import { setUploadHold } from "./uploadHold";
import { clearUploads, queueUploads } from "./backgroundUploads";
import { coalesce } from "./soon";
import {
  assignWaiting,
  waitingHolders,
  type DeviceList,
  type HolderInfo,
  type WaitingOn,
} from "./waiting";

const ON_KEY = "readmax.books.on";
const DATA_KEY = "readmax.books.mobileData";
const SEEN_KEY = "readmax.books.seen";
/** The folders `seen` was read from, joined by commas. */
const SEEN_FOLDER_KEY = "readmax.books.seenFolder";
/** The direction of the last run (direction.ts, turnedFrom). */
const DIRECTION_KEY = "readmax.books.direction";
const PUSHED_KEY = "readmax.books.pushed";
const LISTS_KEY = "readmax.books.lists";
const LAST_KEY = "readmax.books.lastSynced";
const GIB = 1024 ** 3;
/** Uploads stop before the account's free space falls under this. */
export const DRIVE_RESERVE = GIB;
/** The phone keeps this much free; past it, books wait in Drive. */
export const PHONE_RESERVE = 2 * GIB;

export interface BookSyncStatus {
  on: boolean;
  running: boolean;
  /** What the current run is moving, for the Account page. */
  action: "uploading" | "downloading" | null;
  done: number;
  total: number;
  /** Books left for later, and why. */
  waitingForUpload: number;
  /** The devices those books wait for. */
  waitingOn: WaitingOn[];
  waitingForWifi: number;
  waitingForSpace: number;
  driveFull: number;
  lastSynced: number | null;
  error: string | null;
}

/** What Rust lists (store/book_sync.rs, SyncLibrary). */
interface SyncLibrary {
  books: (LocalBook & { path: string })[];
  deleted: LocalDeleted[];
}

interface DeviceState {
  metered: boolean;
  freeBytes: number | null;
}

let status: BookSyncStatus = {
  on: localStorage.getItem(ON_KEY) === "1",
  running: false,
  action: null,
  done: 0,
  total: 0,
  waitingForUpload: 0,
  waitingOn: [],
  waitingForWifi: 0,
  waitingForSpace: 0,
  driveFull: 0,
  lastSynced: Number(localStorage.getItem(LAST_KEY)) || null,
  error: null,
};
const statusListeners = new Set<(s: BookSyncStatus) => void>();
const changedListeners = new Set<() => void>();

function setStatus(patch: Partial<BookSyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l(status));
}

export function bookSyncStatus(): BookSyncStatus {
  return status;
}

export function onBookSyncStatus(
  listener: (s: BookSyncStatus) => void,
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/** A delete from another device changed the library; downloads report
 *  through the folder scan instead. */
export function onLibraryChanged(listener: () => void): () => void {
  changedListeners.add(listener);
  return () => {
    changedListeners.delete(listener);
  };
}

export function mobileDataAllowed(): boolean {
  return localStorage.getItem(DATA_KEY) === "1";
}

export function setUseMobileData(on: boolean) {
  if (on) localStorage.setItem(DATA_KEY, "1");
  else localStorage.removeItem(DATA_KEY);
  setStatus({});
  // Off, too: the background job must learn that it needs Wi-Fi again.
  void bookSyncNow();
}

/** A round is under way that the user asked for with sync off, as in
 *  ../sync.ts. */
let onceOnly = false;
/** The run may go on: turning book sync off ends it. */
const mayRun = () => status.on || onceOnly;

/** Turns book sync on or off on this device. The caller has already asked
 *  Google for the drive.file permission when turning it on. */
export function setBookSyncOn(on: boolean) {
  onceOnly = false;
  if (on) localStorage.setItem(ON_KEY, "1");
  else localStorage.removeItem(ON_KEY);
  setUploadHold(on ? null : "off");
  setStatus({ on, error: null });
  if (on) void bookSyncNow();
  else {
    void clearUploads();
    void tellOthers();
  }
}

/** Lets the other devices say what this one's uploads wait for. Only a
 *  text depends on it, so a failure does not fail book sync. */
async function tellOthers(token?: string, files: DriveFile[] = []) {
  try {
    token ??= (await accessToken()) ?? undefined;
    if (token) await publishDevice(token, files);
  } catch (e) {
    console.warn("BOOKSYNC could not publish this device's state:", e);
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && typeof value === "object" ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

/** What the Account page says when a run fails. */
export function bookErrorText(e: unknown, once = false): string {
  const text = e instanceof Error ? e.message : String(e);
  if (e instanceof DriveError) {
    if (e.status === 401)
      return "Sign in again: Google ended Readmax's access.";
    if (e.status === 403 && /insufficient/i.test(e.reason ?? ""))
      return once
        ? "Readmax may not keep books in your Drive. Turn on Sync, and leave the Drive box ticked."
        : "Readmax may not keep books in your Drive. Turn book sync off and on again, and leave the Drive box ticked.";
    if (e.reason === "storageQuotaExceeded")
      return "Your Google Drive is full, so books cannot be copied there.";
  }
  if (/HTTP 401/.test(text))
    return "Sign in again: Google ended Readmax's access.";
  if (/storageQuotaExceeded/.test(text))
    return "Your Google Drive is full, so books cannot be copied there.";
  if (e instanceof TypeError)
    return once
      ? OFFLINE_ONCE
      : "Offline. Books sync when Readmax is connected again.";
  return logFailure("BOOKSYNC failed", e);
}

/** The other devices' lists: only the files that changed are downloaded. */
async function readLists(
  drive: Account["drive"],
  token: string,
  self: string,
): Promise<DeviceList[]> {
  const listed = await drive.listFiles(token, "library-");
  const before = readJson<Record<string, { t: string; books: LibraryEntry[] }>>(
    LISTS_KEY,
    {},
  );
  const cache: typeof before = {};
  const lists: DeviceList[] = [];
  for (const f of listed) {
    const owner = libraryDeviceOf(f.name);
    if (!owner || owner === self) continue;
    const seen = before[f.id];
    if (seen && seen.t === f.modifiedTime) {
      cache[f.id] = seen;
      lists.push({ device: owner, books: seen.books });
      continue;
    }
    // A partial view could mistake a missing file for a delete.
    const file = parseLibraryFile(await drive.download(token, f.id));
    cache[f.id] = { t: f.modifiedTime, books: file.books };
    lists.push({ device: owner, books: file.books });
  }
  localStorage.setItem(LISTS_KEY, JSON.stringify(cache));
  return lists;
}

/** Which devices the books with no copy in Drive wait for. */
async function findWaiting(
  token: string,
  { files, drive }: Account,
  hashes: string[],
  lists: DeviceList[],
): Promise<WaitingOn[]> {
  const holders = waitingHolders(
    hashes,
    lists,
    lastSeenByDevice(files),
    Date.now(),
  );
  if (!holders.size) return [];
  const ids = new Set([...holders.values()].flat());
  const { metas, names } = await readDeviceInfo(token, files, ids, drive).catch(
    (e: unknown) => {
      console.warn("BOOKSYNC could not read the device names:", e);
      return { metas: {}, names: {} } as Awaited<
        ReturnType<typeof readDeviceInfo>
      >;
    },
  );
  const infos = new Map<string, HolderInfo>();
  for (const id of ids)
    infos.set(id, {
      kind: metas[id]?.kind ?? kindOf(id),
      name: names[id]?.trim() || metas[id]?.name || null,
      uploads: metas[id]?.uploads ?? null,
    });
  return assignWaiting(holders, infos);
}

/** Publishes this device's list, when it changed. */
async function writeOwnList(
  { drive, files }: Pick<Account, "drive" | "files">,
  token: string,
  self: string,
  own: LibraryEntry[],
) {
  const name = libraryFileName(self);
  const text = buildLibraryFile(self, own);
  const sum = digest(text);
  const mine = (await drive.listFiles(token, "library-")).find(
    (f) => f.name === name,
  );
  if (mine && localStorage.getItem(PUSHED_KEY) === sum) return;
  if (mine) await drive.update(token, mine.id, text);
  else {
    // Into the run's listing, or a second write would create another file.
    const id = await drive.create(token, name, text);
    files.push({ id, name, modifiedTime: new Date().toISOString() });
  }
  localStorage.setItem(PUSHED_KEY, sum);
}

async function booksToken(): Promise<string> {
  const token = await accessToken({ books: true });
  if (!token)
    throw new Error(
      "Sign in to Google, and allow Readmax to keep books in your Drive.",
    );
  return token;
}

/** Books in this account's Drive that this device neither has, deleted nor
 *  chose to leave there: waiting for Wi-Fi or space, or never fetched with
 *  book sync off. */
export async function booksOnlyInDrive(): Promise<number> {
  // Without the permission for books, none were ever put there.
  const token = await accessToken({ books: true });
  if (!token) return 0;
  const folders = await readmaxFolders(token, false).catch((e: unknown) => {
    if (e instanceof DriveError && /insufficient/i.test(e.reason ?? ""))
      return [];
    throw e;
  });
  const copies = await listBooks(token, folders);
  const lib = await invoke<SyncLibrary>("book_sync_library");
  const known = new Set([...lib.books, ...lib.deleted].map((b) => b.hash));
  for (const hash of readKeptOut(localStorage).there.books) known.add(hash);
  return new Set(
    copies.filter((c) => !c.trashed && !known.has(c.hash)).map((c) => c.hash),
  ).size;
}

/** The copies seen last time. None when a folder they were in has gone:
 *  its copies went with it, and that is not a delete of each book. */
function seenIn(folders: string[]): Record<string, string> {
  const before = localStorage.getItem(SEEN_FOLDER_KEY)?.split(",") ?? [];
  return before.length && before.every((f) => folders.includes(f))
    ? readJson<Record<string, string>>(SEEN_KEY, {})
    : {};
}

/** The smallest books first, as many as leave Drive its reserve. */
function fitInDrive(uploads: LocalBook[], free: number | null): LocalBook[] {
  let left = free ?? Infinity;
  return [...uploads]
    .sort((a, b) => a.size - b.size)
    .filter((u) => (left -= u.size) >= DRIVE_RESERVE);
}

/** Protects this device's books when its direction changed, before anything
 *  is planned. Stored first: a run that fails halfway must not forget it. */
async function settleDirection(
  { drive, direction }: Account,
  token: string,
  self: string,
  lib: SyncLibrary,
  remote: DeviceList[],
) {
  const last = turnedFrom(localStorage, DIRECTION_KEY, direction);
  if (last === "receive") {
    const mine = (await drive.listFiles(token, "library-")).find(
      (f) => f.name === libraryFileName(self),
    );
    const sent = mine
      ? parseLibraryFile(await drive.download(token, mine.id)).books
      : [];
    localStorage.setItem(
      HELD_KEY,
      JSON.stringify(heldDeletes(lib.deleted, sent)),
    );
  }
  if (last === "send") {
    const origins = readJson<Record<string, number>>(ORIGINS_KEY, {});
    const lists = remote.map((l) => l.books);
    localStorage.setItem(
      ORIGINS_KEY,
      JSON.stringify(keptBooks(lib.books, origins, lists)),
    );
  }
  // A copy trashed in Drive before the change is no news after it either.
  if (last) localStorage.removeItem(SEEN_KEY);
  keepDirection(localStorage, DIRECTION_KEY, direction);
}

/** The books both sides share: what a join left apart (keptOut.ts) is not
 *  sent, fetched, listed or trashed. */
function withoutKept(
  lib: SyncLibrary,
  remote: LibraryEntry[][],
  copies: DriveBook[],
) {
  const entries = newestEntries(remote);
  const listed = (hash: string) => entries.get(hash)?.deleted === false;
  const inDrive = new Set(
    copies
      .filter((c) => !c.trashed && !entries.get(c.hash)?.deleted)
      .map((c) => c.hash),
  );
  const local = new Set(lib.books.map((b) => b.hash));
  const kept = settleKept(localStorage, "books", {
    here: (hash) => local.has(hash),
    there: (hash) => listed(hash) || inDrive.has(hash),
  });
  const apart = new Set([...kept.here.books, ...kept.there.books]);
  const shared = (b: { hash: string }) => !apart.has(b.hash);
  return {
    books: lib.books.filter(shared),
    deleted: lib.deleted.filter(shared),
    remote: remote.map((list) => list.filter(shared)),
    copies: copies.filter(shared),
  };
}

async function runOnce() {
  setStatus({ running: true, error: null, action: null, done: 0, total: 0 });
  try {
    const self = deviceId();
    let token = await booksToken();
    const account = await openAccount(token, self);
    const { drive, direction } = account;
    if (!mayRun()) return;
    const folders = await readmaxFolders(token, sends(direction));
    const folder = folders.length ? folders[0] : null;
    const remote = await readLists(drive, token, self);
    const copies = await listBooks(token, folders);
    const lib = await invoke<SyncLibrary>("book_sync_library");
    await settleDirection(account, token, self, lib, remote);
    const origins = readJson<Record<string, number>>(ORIGINS_KEY, {});
    // While it only gets, a book deleted here stays away.
    const held = sends(direction) ? readJson<Held>(HELD_KEY, {}) : {};
    const shared = withoutKept(
      lib,
      remote.map((l) => l.books),
      copies,
    );
    const plan = planBookSync({
      books: shared.books,
      deleted: shared.deleted.filter((d) => !isHeld(held, d)),
      remote: [...shared.remote, heldCopies(held, shared.copies)],
      drive: shared.copies,
      seen: seenIn(folders),
      origins,
      now: Date.now(),
      direction,
    });

    if (!mayRun()) return;
    let changed = false;
    for (const d of plan.deletes)
      changed = (await invoke<boolean>("book_sync_delete", d)) || changed;
    if (changed) changedListeners.forEach((l) => l());
    localStorage.setItem(SEEN_KEY, JSON.stringify(plan.seen));
    localStorage.setItem(SEEN_FOLDER_KEY, folders.join(","));

    const device = await invoke<DeviceState>("book_sync_device");
    const wifiOnly = isAndroid && device.metered && !mobileDataAllowed();
    let phoneFree = device.freeBytes;
    const driveFree = await freeSpace(token);
    const waitingOn = await findWaiting(
      token,
      account,
      plan.waitingForUpload,
      remote,
    );
    const waiting = {
      waitingForUpload: waitingOn.reduce((sum, w) => sum + w.books, 0),
      waitingOn,
      waitingForWifi: 0,
      waitingForSpace: 0,
      driveFull: 0,
    };
    const downloads = [...plan.downloads].sort((a, b) => a.size - b.size);
    const uploads = fitInDrive(plan.uploads, driveFree);
    waiting.driveFull = plan.uploads.length - uploads.length;

    if (!sends(direction)) await clearUploads();
    // Not for a single round: the job would go on uploading with sync off.
    else if (isAndroid && status.on && folder) {
      const hashes = uploads.map((u) => u.hash);
      await queueUploads(folder, hashes, mobileDataAllowed());
      // Other devices fetch only listed books, and Readmax may be closed
      // when the job uploads these.
      if (hashes.length) await writeOwnList(account, token, self, plan.own);
    }

    setStatus({ action: "downloading", total: downloads.length, done: 0 });
    for (const d of downloads) {
      if (!mayRun()) return;
      if (wifiOnly) {
        waiting.waitingForWifi++;
        continue;
      }
      if (phoneFree !== null && phoneFree - d.size < PHONE_RESERVE) {
        waiting.waitingForSpace++;
        continue;
      }
      token = await booksToken();
      await invoke("book_sync_download", {
        copy: {
          token,
          fileId: d.id,
          hash: d.hash,
          size: d.size,
          md5: d.md5,
          name: d.name,
        },
      });
      origins[d.hash] = d.at;
      localStorage.setItem(ORIGINS_KEY, JSON.stringify(origins));
      if (phoneFree !== null) phoneFree -= d.size;
      setStatus({ done: status.done + 1 });
    }

    setStatus({ action: "uploading", total: uploads.length, done: 0 });
    for (const u of uploads) {
      if (!mayRun() || !folder) return;
      if (wifiOnly) {
        waiting.waitingForWifi++;
        continue;
      }
      token = await booksToken();
      // A previous attempt may have listed the book before the bytes arrived.
      // Invalidate the digest so receivers see a change after upload.
      localStorage.removeItem(PUSHED_KEY);
      await invoke("book_sync_upload", { token, hash: u.hash, parent: folder });
      setStatus({ done: status.done + 1 });
    }

    if (uploads.length && !wifiOnly) await clearUploads();
    if (mayRun() && sends(direction)) {
      await writeOwnList(account, token, self, plan.own);
      // Others must see the original delete time before the copy disappears.
      for (const id of plan.trash) await trash(token, id);
    }

    // Off, or turned off meanwhile: that hold stands.
    if (status.on) {
      const wifi = wifiOnly && uploads.length > 0;
      setUploadHold(wifi ? "wifi" : waiting.driveFull ? "driveFull" : null);
      await tellOthers(token, account.files);
    }

    const now = Date.now();
    localStorage.setItem(LAST_KEY, String(now));
    setStatus({ ...waiting, lastSynced: now });
  } catch (e) {
    setStatus({ error: bookErrorText(e, onceOnly) });
    // Offline is no fault to report, and nothing could be sent anyway.
    if (status.on && !(e instanceof TypeError)) {
      setUploadHold("error");
      await tellOthers();
    }
  } finally {
    setStatus({ running: false, action: null });
  }
}

let running: Promise<void> | null = null;
let again = false;

/** Waits for a run under way, also one that goes on after a sign-out. */
export function bookSyncIdle(): Promise<void> {
  return running ?? Promise.resolve();
}

/** Runs book sync now, or once more after the current run. Never rejects. */
export function bookSyncNow(): Promise<void> {
  return status.on ? run() : Promise.resolve();
}

/** One round with book sync off, which stays off (../oneRound.ts). */
export function bookSyncOnceNow(): Promise<void> {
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

/** Runs book sync a few seconds after the library changed here (books
 *  added, a book deleted), so the other devices see it without this app
 *  having to close and open again. */
export const bookSyncSoon = coalesce(() => void bookSyncNow(), 3000);
