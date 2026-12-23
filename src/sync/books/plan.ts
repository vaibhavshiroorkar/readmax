// Decides what one book sync does, from this device's library, the other
// devices' lists and the Readmax folder in Drive. Pure, so the tests cover
// every rule (plan.test.ts); bookSync.ts carries the plan out.
import { receives, sends, type Direction } from "../direction";
import { newestEntries, type LibraryEntry } from "./libraryFile";

/** A book this device has a present file for (Rust: SyncBook). */
export interface LocalBook {
  hash: string;
  title: string | null;
  author: string | null;
  format: string;
  size: number;
  name: string;
  addedAt: number;
}

export interface LocalDeleted {
  hash: string;
  deletedAt: number;
}

/** A copy of a book that Readmax put in Drive. */
export interface DriveBook {
  id: string;
  hash: string;
  name: string;
  size: number;
  md5: string;
  trashed: boolean;
  createdTime: string;
  /** The Readmax folder it is in: there can be several (driveBooks.ts).
   *  Null: the user moved it somewhere else in Drive. */
  folder: string | null;
}

export interface PlanInput {
  books: LocalBook[];
  deleted: LocalDeleted[];
  /** Other devices' lists. */
  remote: LibraryEntry[][];
  drive: DriveBook[];
  /** Drive file id -> hash, for every copy this device saw in the folder. */
  seen: Record<string, string>;
  /** Hash -> the `at` of the entry a download was made for. A download is
   *  the same book arriving, not a new add, so it must not outrank a delete
   *  made elsewhere while it was on its way. */
  origins: Record<string, number>;
  now: number;
  /** Both ways when left out (direction.ts). */
  direction?: Direction;
}

export interface Plan {
  /** Drive copies to fetch, one per book, with the entry they are for. */
  downloads: (DriveBook & { at: number })[];
  /** Books Drive has no copy of. */
  uploads: LocalBook[];
  /** Another device listed these books before their copies arrived. */
  waitingForUpload: string[];
  /** Deletes to apply here: newer than this device's add. */
  deletes: { hash: string; at: number }[];
  /** Drive copies to move to Drive's trash: deleted books and duplicates. */
  trash: string[];
  /** This device's list, as it stands once the deletes are applied. */
  own: LibraryEntry[];
  /** The next `seen`: the copies alive in Drive now. */
  seen: Record<string, string>;
}

function byCreated(a: DriveBook, b: DriveBook): number {
  return a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id);
}

/** The copies Readmax may put in the trash. One outside its folders is where
 *  the user put it, and stays. */
function inOurFolders(copies: DriveBook[]): DriveBook[] {
  return copies.filter((c) => c.folder !== null);
}

/** All but the oldest of the copies that are the same file in one folder.
 *  The id samples the file, so only Drive's checksum of the whole file proves
 *  two copies the same. A copy in a second Readmax folder stays: that folder
 *  is the user's to tidy. */
function duplicates(oldestFirst: DriveBook[]): DriveBook[] {
  const kept = new Set<string>();
  return inOurFolders(oldestFirst).filter((c) => {
    if (!c.md5) return false;
    const file = `${c.folder} ${c.md5}`;
    if (kept.has(file)) return true;
    kept.add(file);
    return false;
  });
}

export function planBookSync(input: PlanInput): Plan {
  const alive = input.drive.filter((f) => !f.trashed).sort(byCreated);
  const aliveByHash = new Map<string, DriveBook[]>();
  for (const f of alive) {
    const list = aliveByHash.get(f.hash) ?? [];
    list.push(f);
    aliveByHash.set(f.hash, list);
  }

  // Deletes any device made in Readmax. Readmax trashes the Drive copy of a
  // deleted book itself, so a copy gone with one of these is no news.
  const deletedSomewhere = new Set(input.deleted.map((d) => d.hash));
  for (const list of input.remote)
    for (const e of list) if (e.deleted) deletedSomewhere.add(e.hash);

  // The user deleted a book in Drive when Google says that every copy this
  // device saw is in the trash, and nobody deleted it in Readmax. A copy
  // that is only missing proves nothing: Google may have hidden it, or the
  // list may be short. The book then uploads again.
  const trashedIds = new Set(
    input.drive.filter((f) => f.trashed).map((f) => f.id),
  );
  // Send only: a delete made elsewhere, in Drive's web page too, does not
  // reach this device.
  const webDeleted = new Set<string>();
  const take = receives(input.direction);
  const give = sends(input.direction);
  // Only a delete from the main device should reach a receiver.
  if (take && give) {
    const missing = new Set<string>();
    for (const [id, hash] of Object.entries(input.seen)) {
      if (!trashedIds.has(id)) missing.add(hash);
      else if (!aliveByHash.has(hash) && !deletedSomewhere.has(hash))
        webDeleted.add(hash);
    }
    for (const hash of missing) webDeleted.delete(hash);
  }

  const ownBefore: LibraryEntry[] = [
    ...input.books.map((b) => presentEntry(b, input.origins)),
    ...input.deleted.map((d) => deletedEntry(d.hash, d.deletedAt)),
    ...[...webDeleted].map((hash) => deletedEntry(hash, input.now)),
  ];
  // Own entries first: on a tie the local state stays.
  const merged = newestEntries([ownBefore, ...input.remote]);
  // Send only: nothing from elsewhere applies here, but this device leaves a
  // newer change made elsewhere alone. Otherwise the two would upload and
  // trash the same book in turns.
  if (!take) {
    const own = newestEntries([ownBefore]);
    for (const [hash, entry] of merged)
      if (own.get(hash) !== entry) merged.delete(hash);
  }
  const local = new Map(input.books.map((b) => [b.hash, b]));

  const plan: Plan = {
    downloads: [],
    uploads: [],
    waitingForUpload: [],
    deletes: [],
    trash: [],
    own: [],
    seen: Object.fromEntries(alive.map((f) => [f.id, f.hash])),
  };

  for (const [hash, entry] of merged) {
    const here = local.get(hash);
    const copies = aliveByHash.get(hash) ?? [];
    if (entry.deleted) {
      if (take && here && entry.at > presentAt(here, input.origins))
        plan.deletes.push({ hash, at: entry.at });
      if (give) plan.trash.push(...inOurFolders(copies).map((c) => c.id));
      continue;
    }
    // Two devices uploaded the same book at once.
    if (give) plan.trash.push(...duplicates(copies).map((c) => c.id));
    if (here) {
      if (give && copies.length === 0) plan.uploads.push(here);
    } else if (take && copies.length > 0) {
      plan.downloads.push({ ...copies[0], at: entry.at });
    } else if (take) {
      plan.waitingForUpload.push(hash);
    }
  }

  const gone = new Set(plan.deletes.map((d) => d.hash));
  plan.own = [
    ...input.books
      .filter((b) => !gone.has(b.hash) && !webDeleted.has(b.hash))
      .map((b) => presentEntry(b, input.origins)),
    ...input.deleted.map((d) => deletedEntry(d.hash, d.deletedAt)),
    ...plan.deletes.map((d) => deletedEntry(d.hash, d.at)),
    ...[...webDeleted].map((hash) => deletedEntry(hash, input.now)),
  ];
  plan.own = dedupe(plan.own);
  return plan;
}

function presentAt(b: LocalBook, origins: Record<string, number>): number {
  return origins[b.hash] ?? b.addedAt;
}

function presentEntry(
  b: LocalBook,
  origins: Record<string, number>,
): LibraryEntry {
  return {
    hash: b.hash,
    at: presentAt(b, origins),
    deleted: false,
    title: b.title,
    author: b.author,
    format: b.format,
    size: b.size,
  };
}

function deletedEntry(hash: string, at: number): LibraryEntry {
  return { hash, at, deleted: true };
}

/** One entry per book, the newest. */
function dedupe(entries: LibraryEntry[]): LibraryEntry[] {
  return [...newestEntries([entries]).values()].sort((a, b) =>
    a.hash.localeCompare(b.hash),
  );
}
