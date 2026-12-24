// Bookmarks in the user's Drive: each device writes `marks-<device>.json`,
// the marks of the books it has, removed ones included. The newest copy of
// each mark wins, so two devices that both add some keep them all. The rules
// are those of sub-libraries (placesSync.ts). What another device's file said
// is stored with the marks (Rust), so only the time it was read stays here:
// with notes the files can outgrow localStorage.
import { mergeMarks, parseMarks, type Mark } from "../reader/marks/marks";
import {
  keepDirection,
  receives,
  revived,
  sends,
  turnedFrom,
  type Direction,
} from "./direction";
import type { DriveFile } from "./drive";
import { digest } from "./engine";
import { joinedAt, readKeptOut } from "./keptOut";
import type { PlacesDrive } from "./placesSync";

export interface MarksSyncDeps {
  token: string;
  drive: PlacesDrive;
  device: string;
  storage: Pick<Storage, "getItem" | "setItem">;
  /** Every mark stored here, the books this device has, and the library
   *  database's own id (Rust: Store::library_id). */
  state(): Promise<{ marks: Mark[]; books: string[]; library: string }>;
  /** Stores the marks that are newer than the ones here. Returns the books
   *  whose marks changed. */
  apply(marks: Mark[]): Promise<string[]>;
  /** Drops the markers of removed marks. */
  forgetDeleted(): Promise<void>;
  /** Both ways when left out (direction.ts). */
  direction?: Direction;
}

const PREFIX = "marks-";
const READ_KEY = "readmax.sync.marksRead";
const PUSHED_KEY = "readmax.sync.marksPushed";
/** The id of the library database that these notes describe. */
const LIBRARY_KEY = "readmax.sync.marksLibrary";
const DIRECTION_KEY = "readmax.sync.marksDirection";
/** The join (its time) whose removals were dealt with. */
const JOIN_KEY = "readmax.sync.marksJoin";

/** The files read so far, and the books kept apart at the time: once one of
 *  those joins, its marks have to be read again. */
interface Read {
  apart: string;
  times: Record<string, string>;
}

/** Reads another device's file. Throws on one a newer Readmax wrote. */
export function parseMarksFile(text: string): Mark[] {
  const data = JSON.parse(text) as { version?: unknown; marks?: unknown };
  if (data.version !== 1)
    throw new Error(`marks file version ${String(data.version)} is not 1`);
  return parseMarks(data.marks);
}

/** Returns the books whose marks changed here. */
export async function syncMarks(deps: MarksSyncDeps): Promise<string[]> {
  const { token, drive, device, storage, direction } = deps;
  const listed = (await drive.listFiles(token, PREFIX)).filter((f) =>
    f.name.endsWith(".json"),
  );
  const mine = `${PREFIX}${device}.json`;
  const last = turnedFrom(storage, DIRECTION_KEY, direction);
  const join = String(joinedAt(storage));
  const joined = join !== (storage.getItem(JOIN_KEY) ?? "0");
  // Removed under the old account: no news for this one.
  if (joined) await deps.forgetDeleted();

  let changed = await restoreLost(deps, listed, mine);
  if (receives(direction) || last) {
    const apart = new Set(readKeptOut(storage).here.books);
    const { marks, read } = await pull(deps, listed, mine, !!last || joined);
    const remote = marks.filter((m) => !apart.has(m.hash));
    const own = (await deps.state()).marks;
    const back = [
      // Removed in the account before this device joined it.
      ...(joined ? revived(own, remote) : []),
      ...(last ? await undeleted(deps, listed, mine, last, own, remote) : []),
    ];
    const news = mergeMarks(receives(direction) ? remote : [], back);
    if (news.length)
      changed = [...new Set([...changed, ...(await deps.apply(news))])];
    // Only now that the marks are stored: a file noted as read is not read
    // again.
    storage.setItem(READ_KEY, JSON.stringify(read));
  }
  storage.setItem(JOIN_KEY, join);
  keepDirection(storage, DIRECTION_KEY, direction);
  if (sends(direction)) await push(deps, listed, mine);
  return changed;
}

/** The library database can be lost while the notes here stay. The files they
 *  call read then have to be read again, and this device's own file holds the
 *  marks that no other device has: they come back before it is written over. */
async function restoreLost(
  { token, drive, storage, state, apply }: MarksSyncDeps,
  listed: DriveFile[],
  mine: string,
): Promise<string[]> {
  const { library } = await state();
  const known = storage.getItem(LIBRARY_KEY);
  let changed: string[] = [];
  if (known !== null && known !== library) {
    console.warn("SYNC another library database: its marks come back");
    const file = listed.find((f) => f.name === mine);
    if (file)
      changed = await apply(
        parseMarksFile(await drive.download(token, file.id)),
      );
    storage.setItem(READ_KEY, "null");
  }
  storage.setItem(LIBRARY_KEY, library);
  return changed;
}

/** The marks that a change of direction must not delete. */
async function undeleted(
  { token, drive }: MarksSyncDeps,
  listed: DriveFile[],
  mine: string,
  last: Direction,
  own: Mark[],
  remote: Mark[],
): Promise<Mark[]> {
  if (last === "send") return revived(own, remote);
  if (last !== "receive") return [];
  // Its own file holds the removals it sent before it only got: those stand.
  const file = listed.find((f) => f.name === mine);
  const sent = new Set(
    (file ? parseMarksFile(await drive.download(token, file.id)) : [])
      .filter((m) => m.deleted)
      .map((m) => m.id),
  );
  return revived(
    remote,
    own.filter((m) => !sent.has(m.id)),
  );
}

function lastRead(storage: MarksSyncDeps["storage"], apart: string): Read {
  const none = { apart, times: {} };
  try {
    const read = JSON.parse(storage.getItem(READ_KEY) ?? "null") as Read | null;
    return read?.apart === apart && read.times ? read : none;
  } catch (e) {
    console.warn("SYNC reads every marks file again:", e);
    return none;
  }
}

/** The other devices' marks: of every file, or of those changed since. */
async function pull(
  { token, drive, storage }: MarksSyncDeps,
  listed: DriveFile[],
  mine: string,
  every: boolean,
): Promise<{ marks: Mark[]; read: Read }> {
  const apart = digest(JSON.stringify(readKeptOut(storage).here.books));
  const before = lastRead(storage, apart).times;
  const read: Read = { apart, times: {} };
  const lists: Mark[][] = [];
  for (const f of listed) {
    if (f.name === mine) continue;
    if (every || before[f.id] !== f.modifiedTime) {
      // Outside the try: offline must stop the sync, not skip the file.
      const text = await drive.download(token, f.id);
      try {
        lists.push(parseMarksFile(text));
      } catch (e) {
        console.warn(`SYNC skipped ${f.name}:`, e);
        continue;
      }
    }
    read.times[f.id] = f.modifiedTime;
  }
  return { marks: mergeMarks(...lists), read };
}

/** The marks of this device's books, when they changed. */
async function push(deps: MarksSyncDeps, listed: DriveFile[], mine: string) {
  const { token, drive, device, storage } = deps;
  const { marks, books } = await deps.state();
  const apart = new Set(readKeptOut(storage).here.books);
  const here = new Set(books.filter((hash) => !apart.has(hash)));
  const own = marks.filter((m) => here.has(m.hash));
  const text = JSON.stringify({ version: 1, device, marks: own });
  const sum = digest(text);
  const file = listed.find((f) => f.name === mine);
  if (file && storage.getItem(PUSHED_KEY) === sum) return;
  if (file) await drive.update(token, file.id, text);
  else if (own.length) await drive.create(token, mine, text);
  else return;
  storage.setItem(PUSHED_KEY, sum);
}
