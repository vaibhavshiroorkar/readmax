// Places: the user's own sub-libraries, in the side menu below Internet.
// A place holds books (by hash) and its own groups. Its groups are not the
// library's: grouping, renaming or removing in a place changes only the
// place, and the library's groups never change a place (the user,
// 2026-12-21). Books stay the library's: covers, progress and the file.
// Places sync through the user's Drive (src/sync/placesSync.ts): each copy
// carries the time it last changed, and the newest copy of a place wins. A
// deleted place stays as a marker, so the delete reaches the other devices.
// The order of the places in the menu carries its own time (`placedAt`), so
// a reorder here never overwrites a book added to a place elsewhere.
import { booksIn, flatten, groupTree, type GroupNode } from "./groupTree";
import type { BookEntry } from "./books";
import type { Shelf } from "./library";

/** One of a place's own groups. */
export interface PlaceGroup {
  /** "Anime/Frieren": "/" nests, matched ignoring case. */
  path: string;
  /** Its own books, not its subgroups'. */
  books: string[];
}

export interface Place {
  /** Random, the same on every device. */
  id: string;
  name: string;
  /** Library group paths, from before 0.4.44: `migratePlaces` copies
   *  them into `folders` once this device has those groups. */
  groups: string[];
  /** The books at the place's top level. */
  books: string[];
  /** The place's own groups. Missing in a copy from before 0.4.44. */
  folders: PlaceGroup[];
  /** Hand order of books per spot: "" for the top level, else a group's
   *  path in lower case. Missing in a copy from an older version. */
  order: Record<string, string[]>;
  /** The icon in the side menu (ui/placeIcons.ts); none is the default. */
  icon?: string;
  /** Where the user put it in the menu. Without one it comes last. */
  position?: number;
  /** Unix ms of the reorder that set `position`. */
  placedAt?: number;
  createdAt: number;
  /** Unix ms of the last change: the newest copy wins in sync. */
  updatedAt: number;
  deleted: boolean;
}

/** What to put in a place: books, and copies of groups (`copyGroup`). */
export interface Additions {
  books?: string[];
  folders?: PlaceGroup[];
}

const KEY = "readmax.places.v2";
/** 0.4.31: a place was a name for one group. */
const OLD_KEY = "readmax.places";

export function loadPlaces(storage: Storage = localStorage): Place[] {
  try {
    const saved = storage.getItem(KEY);
    if (saved !== null) return parsePlaces(JSON.parse(saved));
    const old: unknown = JSON.parse(storage.getItem(OLD_KEY) ?? "[]");
    const migrated = Array.isArray(old) ? old.flatMap(fromOld) : [];
    // Saved at once, so each keeps its new id from launch to launch.
    savePlaces(migrated, storage);
    return migrated;
  } catch (e) {
    console.warn("Places unreadable, starting with none:", e);
    return [];
  }
}

/** The places in `data`, skipping any entry that is not one. */
export function parsePlaces(data: unknown): Place[] {
  return Array.isArray(data)
    ? data.filter(isPlace).map((p) => ({
        ...p,
        folders: p.folders ?? [],
        order: p.order ?? {},
        icon: typeof p.icon === "string" ? p.icon : undefined,
        ...spot(
          typeof p.position === "number" && typeof p.placedAt === "number"
            ? p
            : {},
        ),
      }))
    : [];
}

/** Where a place sits in the menu, and since when. */
const spot = ({ position, placedAt }: Partial<Place>) => ({
  position,
  placedAt,
});

function fromOld(p: unknown): Place[] {
  const o = p as { id?: unknown; name?: unknown; path?: unknown };
  if (typeof o?.name !== "string" || typeof o.path !== "string") return [];
  // The old id was only unique on this device.
  return [create(o.name, [o.path], 0)];
}

function isStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === "string");
}

function isFolder(f: unknown): f is PlaceGroup {
  const o = f as PlaceGroup;
  return !!o && typeof o.path === "string" && isStrings(o.books);
}

function isPlace(p: unknown): p is Place {
  const o = p as Place;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    isStrings(o.groups) &&
    isStrings(o.books) &&
    (o.folders === undefined ||
      (Array.isArray(o.folders) && o.folders.every(isFolder))) &&
    (o.order === undefined ||
      (!!o.order &&
        typeof o.order === "object" &&
        Object.values(o.order).every(isStrings))) &&
    typeof o.createdAt === "number" &&
    typeof o.updatedAt === "number" &&
    typeof o.deleted === "boolean"
  );
}

export function savePlaces(places: Place[], storage: Storage = localStorage) {
  storage.setItem(KEY, JSON.stringify(places));
}

function create(name: string, groups: string[], now: number): Place {
  return {
    id: crypto.randomUUID(),
    name,
    groups,
    books: [],
    folders: [],
    order: {},
    createdAt: now,
    updatedAt: now,
    deleted: false,
  };
}

/** The places the menu shows: in the user's order, then the ones not placed
 *  yet, oldest first. */
export function livePlaces(places: Place[]): Place[] {
  const at = (p: Place) => p.position ?? Number.MAX_SAFE_INTEGER;
  return places
    .filter((p) => !p.deleted)
    .sort(
      (a, b) =>
        at(a) - at(b) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );
}

/** Puts the places in the menu in the order of `ids`. */
export function orderPlaces(
  places: Place[],
  ids: string[],
  now: number,
): Place[] {
  return places.map((p) => {
    const position = ids.indexOf(p.id);
    return position < 0 ? p : { ...p, position, placedAt: now };
  });
}

export function addPlace(places: Place[], name: string, now: number) {
  return [...places, create(name, [], now)];
}

function change(
  places: Place[],
  id: string,
  now: number,
  edit: (p: Place) => Partial<Place>,
): Place[] {
  return places.map((p) =>
    p.id === id ? { ...p, ...edit(p), updatedAt: now } : p,
  );
}

export function renamePlace(
  places: Place[],
  id: string,
  name: string,
  now: number,
) {
  return change(places, id, now, () => ({ name }));
}

export function setPlaceIcon(
  places: Place[],
  id: string,
  icon: string,
  now: number,
) {
  return change(places, id, now, () => ({ icon }));
}

/** Keeps a marker so the delete syncs; what it listed stays untouched. */
export function deletePlace(places: Place[], id: string, now: number) {
  return change(places, id, now, () => ({
    deleted: true,
    groups: [],
    books: [],
    folders: [],
    order: {},
  }));
}

const key = (path: string) => path.toLowerCase();

/** True when `path` is `root` or below it, ignoring case. */
function within(path: string, root: string): boolean {
  const p = key(path);
  const r = key(root);
  return p === r || p.startsWith(`${r}/`);
}

const unique = (hashes: string[]) => [...new Set(hashes)];

/** Merges `add` into `folders`: a path already there (any case) keeps its
 *  spelling and gains the books. */
function mergeFolders(folders: PlaceGroup[], add: PlaceGroup[]): PlaceGroup[] {
  const out = folders.map((f) => ({ ...f }));
  for (const f of add) {
    const seen = out.find((o) => key(o.path) === key(f.path));
    if (seen) seen.books = unique([...seen.books, ...f.books]);
    else out.push({ path: f.path, books: unique(f.books) });
  }
  return out;
}

/** A library group as the place's own: the group under its last name, its
 *  subgroups below it, each with the books it holds now. */
export function copyGroup(node: GroupNode, books: BookEntry[]): PlaceGroup[] {
  return flatten([node]).map((n) => ({
    path: node.name + n.path.slice(node.path.length),
    books: booksIn(books, n).map((b) => b.hash),
  }));
}

/** Copies the library groups a place listed before 0.4.44 into its own
 *  groups. A path this device lacks waits in `groups` for a later run.
 *  Keeps `updatedAt`: every device makes the same copy from synced groups,
 *  and a newer edit from elsewhere must still win. Call it only once the
 *  library has loaded. Returns `places` itself when nothing changed. */
export function migratePlaces(
  places: Place[],
  tree: GroupNode[],
  books: BookEntry[],
): Place[] {
  let changed = false;
  const next = places.map((p) => {
    if (p.deleted || p.groups.length === 0) return p;
    const found = p.groups.map((g) => findIn(tree, g));
    if (found.every((n) => n === null)) return p;
    changed = true;
    return {
      ...p,
      groups: p.groups.filter((_, i) => found[i] === null),
      folders: mergeFolders(
        p.folders,
        found.flatMap((n) => (n ? copyGroup(n, books) : [])),
      ),
    };
  });
  return changed ? next : places;
}

function findIn(tree: GroupNode[], path: string): GroupNode | null {
  return flatten(tree).find((n) => key(n.path) === key(path)) ?? null;
}

/** A place as the library page shows it: its own groups as a tree of
 *  stand-in rows (negative ids), and its books with `shelves` set to those
 *  ids, so the library's tile and grid code works on it unchanged. */
export interface PlaceView {
  tree: GroupNode[];
  /** Every book in the place, top level or in a group, each once. */
  books: BookEntry[];
  /** The books at the place's top level. */
  top: BookEntry[];
  /** Stand-in row id to the group's path. */
  paths: Map<number, string>;
}

export function placeView(place: Place, library: BookEntry[]): PlaceView {
  // Every level gets a row, so books can go into an implied parent too.
  const all: string[] = [];
  for (const f of place.folders) {
    const levels = f.path.split("/");
    for (let i = 1; i <= levels.length; i++) {
      const path = levels.slice(0, i).join("/");
      if (!all.some((p) => key(p) === key(path))) all.push(path);
    }
  }
  const paths = new Map(all.map((path, i) => [-(i + 1), path]));
  const idOf = new Map(all.map((path, i) => [key(path), -(i + 1)]));
  // Tiles follow the place's own order; an implied parent comes last.
  const at = (path: string) => {
    const i = place.folders.findIndex((f) => key(f.path) === key(path));
    return i < 0 ? null : i;
  };
  const shelves: Shelf[] = all.map((name, i) => ({
    id: -(i + 1),
    name,
    createdAt: 0,
    position: at(name),
  }));
  const holders = new Map<string, number[]>();
  for (const f of place.folders)
    for (const h of f.books)
      holders.set(h, [...(holders.get(h) ?? []), idOf.get(key(f.path))!]);
  const topSet = new Set(place.books);
  const books = library
    .filter((b) => topSet.has(b.hash) || holders.has(b.hash))
    .map((b) => ({ ...b, shelves: uniqueIds(holders.get(b.hash) ?? []) }));
  return {
    tree: groupTree(shelves),
    books,
    top: books.filter((b) => topSet.has(b.hash)),
    paths,
  };
}

const uniqueIds = (ids: number[]) => [...new Set(ids)];

/** The path of a stand-in row id from `placeView`. */
export function toPlaceGroup(view: PlaceView, id: number): string | null {
  return view.paths.get(id) ?? null;
}

function withPlace(
  places: Place[],
  id: string,
  now: number,
  edit: (p: Place) => Partial<Place>,
): Place[] {
  return change(places, id, now, (p) => {
    const next = { ...p, ...edit(p) };
    return {
      books: unique(next.books),
      folders: next.folders.map((f) => ({ ...f, books: unique(f.books) })),
      order: next.order,
    };
  });
}

/** Puts books (at the top level, or in the place's group `into`) and group
 *  copies in a place. With `into`, the books leave the top level, and with
 *  `from` too they leave that group: a move. */
export function addToPlace(
  places: Place[],
  id: string,
  add: Additions,
  now: number,
  into?: string,
  from?: string,
): Place[] {
  const hashes = add.books ?? [];
  return withPlace(places, id, now, (p) => {
    let folders = mergeFolders(p.folders, add.folders ?? []);
    if (into === undefined) return { books: [...p.books, ...hashes], folders };
    if (from !== undefined)
      folders = folders.map((f) =>
        key(f.path) === key(from)
          ? { ...f, books: f.books.filter((h) => !hashes.includes(h)) }
          : f,
      );
    folders = mergeFolders(folders, [{ path: into, books: hashes }]);
    return { books: p.books.filter((h) => !hashes.includes(h)), folders };
  });
}

/** Makes an empty group in the place. */
export function newPlaceGroup(
  places: Place[],
  id: string,
  path: string,
  now: number,
): Place[] {
  return addToPlace(places, id, { folders: [{ path, books: [] }] }, now);
}

/** Sets the place's top-level books and adds group copies: what "From your
 *  library" ticked. */
export function fillPlace(
  places: Place[],
  id: string,
  fill: { books: string[]; folders: PlaceGroup[] },
  now: number,
): Place[] {
  return withPlace(places, id, now, (p) => ({
    books: fill.books,
    folders: mergeFolders(p.folders, fill.folders),
  }));
}

/** Takes books out of one spot in the place: its top level (`path` null)
 *  or one of its groups. Never touches the library. */
export function removeInPlace(
  places: Place[],
  id: string,
  path: string | null,
  hashes: string[],
  now: number,
): Place[] {
  const out = (list: string[]) => list.filter((h) => !hashes.includes(h));
  return withPlace(places, id, now, (p) =>
    path === null
      ? { books: out(p.books) }
      : {
          folders: p.folders.map((f) =>
            key(f.path) === key(path) ? { ...f, books: out(f.books) } : f,
          ),
        },
  );
}

/** Takes books out of the place's group `path`; one in no other group of
 *  the place goes to its top level, so it stays in the place. */
export function ungroupInPlace(
  places: Place[],
  id: string,
  path: string,
  hashes: string[],
  now: number,
): Place[] {
  const removed = removeInPlace(places, id, path, hashes, now);
  const p = removed.find((x) => x.id === id);
  if (!p) return places;
  const held = new Set(p.folders.flatMap((f) => f.books));
  return withPlace(removed, id, now, (q) => ({
    books: [...q.books, ...hashes.filter((h) => !held.has(h))],
  }));
}

/** Renames the place's group and the ones below it: "Anime" to
 *  "Shows/Anime" carries "Anime/Frieren" along. A path that is already
 *  there takes the books in. */
export function renamePlaceGroup(
  places: Place[],
  id: string,
  from: string,
  to: string,
  now: number,
): Place[] {
  const moved = (path: string) =>
    within(path, from) ? to + path.slice(from.length) : path;
  return withPlace(places, id, now, (p) => ({
    // In place, so the tile keeps its spot; a clash takes the books in.
    folders: mergeFolders(
      [],
      p.folders.map((f) => ({ ...f, path: moved(f.path) })),
    ),
    order: Object.fromEntries(
      Object.entries(p.order).map(([k, v]) => [
        k === "" ? k : key(moved(k)),
        v,
      ]),
    ),
  }));
}

/** Takes the place's group and the ones below it out of the place. */
export function removePlaceGroup(
  places: Place[],
  id: string,
  path: string,
  now: number,
): Place[] {
  return withPlace(places, id, now, (p) => ({
    folders: p.folders.filter((f) => !within(f.path, path)),
    order: Object.fromEntries(
      Object.entries(p.order).filter(([k]) => k === "" || !within(k, path)),
    ),
  }));
}

/** Places some of the place's groups in the order given (one level's
 *  siblings, from a drag). They take the spots they held between them, so
 *  every other group stays where it was. A parent implied by its
 *  subgroups gets a row first. */
export function orderPlaceGroups(
  places: Place[],
  id: string,
  paths: string[],
  now: number,
): Place[] {
  return withPlace(places, id, now, (p) => {
    const folders = mergeFolders(
      p.folders,
      paths.map((path) => ({ path, books: [] })),
    );
    const listed = (f: PlaceGroup) =>
      paths.findIndex((path) => key(path) === key(f.path));
    const spots = folders.flatMap((f, i) => (listed(f) < 0 ? [] : [i]));
    const sorted = folders
      .filter((f) => listed(f) >= 0)
      .sort((a, b) => listed(a) - listed(b));
    const out = [...folders];
    spots.forEach((spot, i) => (out[spot] = sorted[i]));
    return { folders: out };
  });
}

/** The key of a spot's book order: the top level (null) or a group. */
export const orderKey = (path: string | null) =>
  path === null ? "" : key(path);

/** Sets the hand order of books at one spot in the place. */
export function orderInPlace(
  places: Place[],
  id: string,
  path: string | null,
  hashes: string[],
  now: number,
): Place[] {
  return withPlace(places, id, now, (p) => ({
    order: { ...p.order, [orderKey(path)]: hashes },
  }));
}

/** The places of `kept` that `other` deleted later, just newer than that:
 *  merged in, they undo the deletes (sync/direction.ts, turnedFrom). */
export function revivedPlaces(kept: Place[], other: Place[]): Place[] {
  const gone = new Map(
    other.filter((p) => p.deleted).map((p) => [p.id, p.updatedAt]),
  );
  return kept.flatMap((p) => {
    const at = gone.get(p.id);
    return !p.deleted && at !== undefined && at >= p.updatedAt
      ? [{ ...p, updatedAt: at + 1 }]
      : [];
  });
}

/** Every copy of every place, own first: the newest copy of each wins, and
 *  a tie keeps this device's. Its spot in the menu is merged apart from the
 *  rest, by the newest reorder. */
export function mergePlaces(own: Place[], ...others: Place[][]): Place[] {
  const best = new Map<string, Place>();
  for (const list of [own, ...others])
    for (const p of list) {
      const seen = best.get(p.id);
      if (!seen) {
        best.set(p.id, p);
        continue;
      }
      const newest = p.updatedAt > seen.updatedAt ? p : seen;
      const placed = (p.placedAt ?? 0) > (seen.placedAt ?? 0) ? p : seen;
      best.set(
        p.id,
        newest === placed ? newest : { ...newest, ...spot(placed) },
      );
    }
  return [...best.values()];
}
