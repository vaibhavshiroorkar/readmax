// The cheap check behind sync on its own. Every device keeps its own files in
// the app-data folder (positions-, places-, settings-, library-<device>), so
// one list of that folder says whether another device wrote since the last
// full sync here: 100 Drive quota units, against about 700 for a full sync
// of progress, settings and books. The full sync runs only when one did.
import type { DriveFile } from "./drive";

const SEEN_KEY = "readmax.sync.remoteSeen";

type Store = Pick<Storage, "getItem" | "setItem">;

/** The other devices' files and when each last changed. Every file name
 *  carries its device's id, so this device's own writes leave it alone. */
export function remoteMark(files: DriveFile[], self: string): string {
  return files
    .filter((f) => !f.name.includes(self))
    .map((f) => `${f.name}@${f.modifiedTime}`)
    .sort()
    .join("|");
}

export interface WatchDeps {
  token(): Promise<string | null>;
  listAll(token: string): Promise<DriveFile[]>;
  device: string;
  storage: Store;
}

/** The new mark when another device wrote since `markSeen`, else null.
 *  Null as well when signed out. */
export async function remoteChange(deps: WatchDeps): Promise<string | null> {
  const token = await deps.token();
  if (!token) return null;
  const mark = remoteMark(await deps.listAll(token), deps.device);
  return mark === deps.storage.getItem(SEEN_KEY) ? null : mark;
}

export function markSeen(storage: Store, mark: string): void {
  storage.setItem(SEEN_KEY, mark);
}

export interface AutoSyncDeps extends WatchDeps {
  /** Progress or book sync is on. */
  enabled(): boolean;
  /** The full sync: progress, places, settings, then books. Never rejects. */
  sync(): Promise<void>;
  /** The last full sync ended in an error. */
  failed(): boolean;
}

/** One automatic round. `force` runs the full sync even with nothing new
 *  (launch, network back, the 5 minute fallback). The mark is read before
 *  the sync, so a write made during it is seen at the next check. */
export async function autoSync(
  deps: AutoSyncDeps,
  force: boolean,
): Promise<void> {
  if (!deps.enabled()) return;
  let mark: string | null = null;
  try {
    mark = await remoteChange(deps);
  } catch (e) {
    // Offline or Drive refused: the next check, the online event or a full
    // sync (which shows its error on the Account page) covers it.
    console.warn("SYNC check failed:", e);
    if (!force) return;
  }
  if (mark === null && !force) return;
  await deps.sync();
  if (mark !== null && !deps.failed()) markSeen(deps.storage, mark);
}
