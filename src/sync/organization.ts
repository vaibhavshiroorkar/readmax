// Groups, their books, tags, renamed titles, reading marks, favourites and
// tier lists as registers (registers.ts). Rust reads and writes the tables
// (src-tauri/src/store/sync_library.rs); the key format lives only here. Group
// names match ignoring case, as on one device.
import type { ReadMark } from "../library/books";
import { isReadMark } from "../library/status";
import type { TierBook, TierList, TierRow } from "../tiers/tiers";
import type { Changes, Json, Known, Snapshot } from "./registers";

export interface SyncGroup {
  name: string;
  position: number | null;
}
export interface SyncMember {
  group: string;
  hash: string;
}
export interface SyncTag {
  hash: string;
  tag: string;
}
/** A book's title set by Rename. */
export interface SyncTitle {
  hash: string;
  title: string;
}
/** A book marked To read or Finished by hand. */
export interface SyncReadMark {
  hash: string;
  mark: ReadMark;
}

export interface OrganizationState {
  /** The library database's own id (Rust: Store::library_id). */
  library: string;
  hashes: string[];
  groups: SyncGroup[];
  members: SyncMember[];
  tags: SyncTag[];
  titles: SyncTitle[];
  readMarks: SyncReadMark[];
  /** Hashes of the favourites. */
  favourites: string[];
  tierLists: TierList[];
  /** Also the ones whose book is not in this library. */
  tierBooks: TierBook[];
}

export interface OrganizationChanges {
  groups: SyncGroup[];
  removeGroups: string[];
  addMembers: SyncMember[];
  removeMembers: SyncMember[];
  addTags: SyncTag[];
  removeTags: SyncTag[];
  setTitles: SyncTitle[];
  /** Hashes that go back to their own title. */
  removeTitles: string[];
  setReadMarks: SyncReadMark[];
  /** Hashes whose status comes from progress again. */
  removeReadMarks: string[];
  addFavourites: string[];
  removeFavourites: string[];
  setTierLists: TierList[];
  /** Ids. Their books go with them. */
  removeTierLists: string[];
  setTierBooks: TierBook[];
  removeTierBooks: TierSpot[];
}

type TierSpot = Pick<TierBook, "list" | "hash">;

const GROUP = "group.";
const MEMBER = "member.";
const TAG = "tag.";
/** `title.<hash>`: the book's title set by Rename. */
const TITLE = "title.";
/** `readMark.<hash>`: "toRead" or "finished". */
const READ_MARK = "readMark.";
/** `favourite.<hash>`: true. */
const FAVOURITE = "favourite.";
/** `tierList.<id>`: its name and rows. */
const TIER_LIST = "tierList.";
/** `tierBook.<list id>|<hash>`: one book's row and spot, so books moved on
 *  two devices at once both stay where they were put. */
const TIER_BOOK = "tierBook.";

/** A book hash is hex, so `|` can split a key safely. */
const memberKey = (group: string, hash: string) =>
  `${MEMBER}${group.toLowerCase()}|${hash}`;
const tagKey = (hash: string, tag: string) => `${TAG}${hash}|${tag}`;

function splitMember(key: string): SyncMember {
  const rest = key.slice(MEMBER.length);
  const cut = rest.lastIndexOf("|");
  return { group: rest.slice(0, cut), hash: rest.slice(cut + 1) };
}

function splitTag(key: string): SyncTag {
  const rest = key.slice(TAG.length);
  const cut = rest.indexOf("|");
  return { hash: rest.slice(0, cut), tag: rest.slice(cut + 1) };
}

/** A list's id is hex too. */
function splitTierBook(key: string): TierSpot {
  const [list, hash] = key.slice(TIER_BOOK.length).split("|");
  return { list, hash };
}

/** The book and the group or tier list (as its own key) that `key` belongs
 *  to. */
export function keyParts(key: string): { group?: string; book?: string } {
  if (key.startsWith(MEMBER)) {
    const { group, hash } = splitMember(key);
    return { group: GROUP + group, book: hash };
  }
  if (key.startsWith(TIER_BOOK)) {
    const { list, hash } = splitTierBook(key);
    return { group: TIER_LIST + list, book: hash };
  }
  if (key.startsWith(TAG)) return { book: splitTag(key).hash };
  for (const own of [TITLE, READ_MARK, FAVOURITE])
    if (key.startsWith(own)) return { book: key.slice(own.length) };
  return {};
}

export function isOrganizationKey(key: string): boolean {
  return [
    GROUP,
    MEMBER,
    TAG,
    TITLE,
    READ_MARK,
    FAVOURITE,
    TIER_LIST,
    TIER_BOOK,
  ].some((p) => key.startsWith(p));
}

export function organizationSnapshot(state: OrganizationState): Snapshot {
  const snap: Snapshot = {};
  for (const g of state.groups)
    snap[GROUP + g.name.toLowerCase()] = { name: g.name, position: g.position };
  for (const m of state.members) snap[memberKey(m.group, m.hash)] = true;
  for (const t of state.tags) snap[tagKey(t.hash, t.tag)] = true;
  for (const t of state.titles) snap[TITLE + t.hash] = t.title;
  for (const m of state.readMarks) snap[READ_MARK + m.hash] = m.mark;
  for (const hash of state.favourites) snap[FAVOURITE + hash] = true;
  for (const { id, name, rows } of state.tierLists)
    snap[TIER_LIST + id] = { name, rows: rows.map((r) => ({ ...r })) };
  for (const { list, hash, ...rest } of state.tierBooks)
    snap[`${TIER_BOOK}${list}|${hash}`] = rest;
  return snap;
}

/** What belongs to a book can only be held while the book is here, except
 *  its place in a tier list, which needs no book. */
export function organizationKnown(state: OrganizationState): Known {
  const here = new Set(state.hashes);
  return (key) => {
    if (key.startsWith(TIER_BOOK)) return true;
    const { book } = keyParts(key);
    return book === undefined || here.has(book);
  };
}

function isGroup(v: unknown): v is SyncGroup {
  if (!v || typeof v !== "object") return false;
  const g = v as Record<string, unknown>;
  return (
    typeof g.name === "string" &&
    (g.position === null || typeof g.position === "number")
  );
}

type Fields = Partial<Record<string, Json>>;

const isObject = (v: Json): v is Record<string, Json> =>
  !!v && typeof v === "object" && !Array.isArray(v);

function readRow(v: Json): TierRow | null {
  if (!isObject(v)) return null;
  const { id, name, colour }: Fields = v;
  return Number.isSafeInteger(id) &&
    typeof name === "string" &&
    Number.isSafeInteger(colour)
    ? { id: id as number, name, colour: colour as number }
    : null;
}

/** Null for a list this version cannot read: it stays in sync's notes. */
function readTierList(key: string, v: Json): TierList | null {
  if (!isObject(v)) return null;
  const { name, rows }: Fields = v;
  if (typeof name !== "string" || !Array.isArray(rows)) return null;
  const read = rows.map(readRow);
  return read.every((r) => r !== null)
    ? { id: key.slice(TIER_LIST.length), name, rows: read }
    : null;
}

function readTierBook(key: string, v: Json): TierBook | null {
  if (!isObject(v)) return null;
  const { row, spot, title, author }: Fields = v;
  return (row === null || Number.isSafeInteger(row)) &&
    Number.isSafeInteger(spot) &&
    typeof title === "string" &&
    (author === null || typeof author === "string")
    ? {
        ...splitTierBook(key),
        row: row as number | null,
        spot: spot as number,
        title,
        author,
      }
    : null;
}

/** The library's share of `c`, in the shape Rust takes. */
export function organizationChanges(c: Changes): OrganizationChanges | null {
  const out: OrganizationChanges = {
    groups: [],
    removeGroups: [],
    addMembers: [],
    removeMembers: [],
    addTags: [],
    removeTags: [],
    setTitles: [],
    removeTitles: [],
    setReadMarks: [],
    removeReadMarks: [],
    addFavourites: [],
    removeFavourites: [],
    setTierLists: [],
    removeTierLists: [],
    setTierBooks: [],
    removeTierBooks: [],
  };
  for (const [key, v] of Object.entries(c.set)) {
    if (key.startsWith(GROUP) && isGroup(v)) out.groups.push(v);
    else if (key.startsWith(MEMBER)) out.addMembers.push(splitMember(key));
    else if (key.startsWith(TAG)) out.addTags.push(splitTag(key));
    else if (key.startsWith(TITLE) && typeof v === "string" && v)
      out.setTitles.push({ hash: key.slice(TITLE.length), title: v });
    else if (key.startsWith(READ_MARK) && isReadMark(v))
      out.setReadMarks.push({ hash: key.slice(READ_MARK.length), mark: v });
    else if (key.startsWith(FAVOURITE) && v === true)
      out.addFavourites.push(key.slice(FAVOURITE.length));
    else if (key.startsWith(TIER_LIST)) {
      const list = readTierList(key, v);
      if (list) out.setTierLists.push(list);
    } else if (key.startsWith(TIER_BOOK)) {
      const book = readTierBook(key, v);
      if (book) out.setTierBooks.push(book);
    }
  }
  for (const key of c.remove) {
    if (key.startsWith(GROUP)) out.removeGroups.push(key.slice(GROUP.length));
    else if (key.startsWith(MEMBER)) out.removeMembers.push(splitMember(key));
    else if (key.startsWith(TAG)) out.removeTags.push(splitTag(key));
    else if (key.startsWith(TITLE))
      out.removeTitles.push(key.slice(TITLE.length));
    else if (key.startsWith(READ_MARK))
      out.removeReadMarks.push(key.slice(READ_MARK.length));
    else if (key.startsWith(FAVOURITE))
      out.removeFavourites.push(key.slice(FAVOURITE.length));
    else if (key.startsWith(TIER_LIST))
      out.removeTierLists.push(key.slice(TIER_LIST.length));
    else if (key.startsWith(TIER_BOOK))
      out.removeTierBooks.push(splitTierBook(key));
  }
  const empty = Object.values(out).every((list) => list.length === 0);
  return empty ? null : out;
}
