// Places: the user's own sub-libraries, in the side menu below Internet.
// A place lists groups (by path) and books (by hash) from the library; it
// never moves or changes them, so All books still shows everything. Places
// sync through the user's Drive (src/sync/placesSync.ts): each copy carries
// the time it last changed, and the newest copy of a place wins. A deleted
// place stays as a marker, so the delete reaches the other devices.
import { booksUnder, findGroup, type GroupNode } from "./groupTree";
import type { BookEntry } from "./books";

export interface Place {
  /** Random, the same on every device. */
  id: string;
  name: string;
  /** Group paths, matched ignoring case. Groups do not sync, so a group
   *  shows on another device only when it has a group of that name. */
  groups: string[];
  /** Book hashes. */
  books: string[];
  createdAt: number;
  /** Unix ms of the last change: the newest copy wins in sync. */
  updatedAt: number;
  deleted: boolean;
}

export interface Members {
  groups: string[];
  books: string[];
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
  return Array.isArray(data) ? data.filter(isPlace) : [];
}

function fromOld(p: unknown): Place[] {
  const o = p as { id?: unknown; name?: unknown; path?: unknown };
  if (typeof o?.name !== "string" || typeof o.path !== "string") return [];
  // The old id was only unique on this device.
  return [create(o.name, [o.path], 0)];
}

function isStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === "string");
}

function isPlace(p: unknown): p is Place {
  const o = p as Place;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    isStrings(o.groups) &&
    isStrings(o.books) &&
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
    createdAt: now,
    updatedAt: now,
    deleted: false,
  };
}

/** The places the menu shows, oldest first. */
export function livePlaces(places: Place[]): Place[] {
  return places
    .filter((p) => !p.deleted)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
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

/** Keeps a marker so the delete syncs; what it listed stays untouched. */
export function deletePlace(places: Place[], id: string, now: number) {
  return change(places, id, now, () => ({
    deleted: true,
    groups: [],
    books: [],
  }));
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Sets what the place lists. */
export function setMembers(
  places: Place[],
  id: string,
  members: Members,
  now: number,
) {
  return change(places, id, now, () => ({
    groups: members.groups.filter(
      (g, i, all) => all.findIndex((o) => same(o, g)) === i,
    ),
    books: [...new Set(members.books)],
  }));
}

export function addToPlace(
  places: Place[],
  id: string,
  add: Partial<Members>,
  now: number,
) {
  const place = places.find((p) => p.id === id);
  if (!place) return places;
  return setMembers(
    places,
    id,
    {
      groups: [...place.groups, ...(add.groups ?? [])],
      books: [...place.books, ...(add.books ?? [])],
    },
    now,
  );
}

export function removeFromPlace(
  places: Place[],
  id: string,
  remove: Partial<Members>,
  now: number,
) {
  const place = places.find((p) => p.id === id);
  if (!place) return places;
  const books = new Set(remove.books ?? []);
  return setMembers(
    places,
    id,
    {
      groups: place.groups.filter(
        (g) => !(remove.groups ?? []).some((r) => same(r, g)),
      ),
      books: place.books.filter((h) => !books.has(h)),
    },
    now,
  );
}

/** A group renamed or moved: "Anime" to "Shows/Anime" carries "Anime/NHK"
 *  along. Only the places that change get a new time. */
export function renameGroupInPlaces(
  places: Place[],
  from: string,
  to: string,
  now: number,
): Place[] {
  const f = from.toLowerCase();
  const moved = (g: string) => {
    const l = g.toLowerCase();
    if (l === f) return to;
    if (l.startsWith(`${f}/`)) return to + g.slice(from.length);
    return g;
  };
  return places.map((p) => {
    if (p.deleted || !p.groups.some((g) => moved(g) !== g)) return p;
    return { ...p, groups: p.groups.map(moved), updatedAt: now };
  });
}

/** Every copy of every place, own first: the newest copy of each wins, and
 *  a tie keeps this device's. */
export function mergePlaces(own: Place[], ...others: Place[][]): Place[] {
  const best = new Map<string, Place>();
  for (const list of [own, ...others])
    for (const p of list) {
      const seen = best.get(p.id);
      if (!seen || p.updatedAt > seen.updatedAt) best.set(p.id, p);
    }
  return [...best.values()];
}

/** The place's groups this device has, in the place's order. */
export function placeGroups(place: Place, tree: GroupNode[]): GroupNode[] {
  return place.groups
    .map((path) => findGroup(tree, path))
    .filter((n): n is GroupNode => n !== null);
}

/** The place's own books, then (for a search) every book in its groups. */
export function placeBooks(
  place: Place,
  tree: GroupNode[],
  books: BookEntry[],
  withGroups: boolean,
): BookEntry[] {
  const hashes = new Set(place.books);
  const own = books.filter((b) => hashes.has(b.hash));
  if (!withGroups) return own;
  const seen = new Set(own.map((b) => b.hash));
  const under = placeGroups(place, tree)
    .flatMap((n) => booksUnder(books, n))
    .filter((b) => !seen.has(b.hash) && (seen.add(b.hash), true));
  return [...own, ...under];
}
