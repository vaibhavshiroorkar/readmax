// The one copy of the places on this device, shared by the side menu, the
// library page and sync, which changes it from outside React.
import { useSyncExternalStore } from "react";
import { loadPlaces, savePlaces, type Place } from "./places";

let places: Place[] | null = null;
const listeners = new Set<() => void>();
const editListeners = new Set<() => void>();

export function getPlaces(): Place[] {
  places ??= loadPlaces();
  return places;
}

function set(next: Place[]) {
  places = next;
  savePlaces(next);
  listeners.forEach((l) => l());
}

/** A change the user made here: it also tells sync to push soon. */
export function editPlaces(edit: (places: Place[]) => Place[]) {
  set(edit(getPlaces()));
  editListeners.forEach((l) => l());
}

/** Places merged in from other devices. */
export function replacePlaces(next: Place[]) {
  set(next);
}

export function onPlacesEdited(listener: () => void): () => void {
  editListeners.add(listener);
  return () => editListeners.delete(listener);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePlaces(): Place[] {
  return useSyncExternalStore(subscribe, getPlaces);
}

/** Tests start from what their storage holds. */
export function resetPlacesStore() {
  places = null;
}
