// Places: the user's own entries in the side menu, below Internet. Each is
// a name for one of their groups. They are a choice of this device's menu,
// so they live in localStorage and are not synced.
import { findGroup, flatten, type GroupNode } from "./groupTree";

export interface Place {
  id: string;
  name: string;
  /** The group's row, when it has one: the place follows it through a
   *  rename or a move. */
  shelf: number | null;
  /** The group's path when added, for a group only implied by its
   *  children (no row of its own). */
  path: string;
}

const KEY = "readmax.places";

export function loadPlaces(storage: Storage = localStorage): Place[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter(isPlace) : [];
  } catch (e) {
    console.warn("Side menu places unreadable, starting with none:", e);
    return [];
  }
}

function isPlace(p: unknown): p is Place {
  const o = p as Place;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    typeof o.path === "string" &&
    (o.shelf === null || typeof o.shelf === "number")
  );
}

export function savePlaces(places: Place[], storage: Storage = localStorage) {
  storage.setItem(KEY, JSON.stringify(places));
}

export function addPlace(
  places: Place[],
  node: GroupNode,
  name: string,
): Place[] {
  const id = `${Date.now().toString(36)}-${places.length}`;
  return [
    ...places,
    { id, name, shelf: node.shelf?.id ?? null, path: node.path },
  ];
}

export function renamePlace(places: Place[], id: string, name: string) {
  return places.map((p) => (p.id === id ? { ...p, name } : p));
}

export function removePlace(places: Place[], id: string) {
  return places.filter((p) => p.id !== id);
}

/** The group a place opens, or null when it is gone. */
export function resolvePlace(
  place: Place,
  tree: GroupNode[],
): GroupNode | null {
  if (place.shelf !== null)
    return flatten(tree).find((n) => n.shelf?.id === place.shelf) ?? null;
  return findGroup(tree, place.path);
}
