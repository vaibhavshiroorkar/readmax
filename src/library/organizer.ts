// Where group actions land: the library's groups, or a place's own. The
// selection bar, the group menu and New group call these, so the same
// buttons work in both and a place never changes the library's groups.
import { groupPath } from "./groupTree";
import * as library from "./library";
import type { Shelf } from "./library";
import {
  addToPlace,
  newPlaceGroup,
  removePlaceGroup,
  renamePlaceGroup,
  ungroupInPlace,
  type Place,
  type PlaceView,
} from "./places";
import { editPlaces } from "./placesStore";

export interface Organizer {
  /** Adds the books to `add`, takes them off `remove`, or both: a move.
   *  In a place, taking them off alone puts them at its top level. */
  changeShelves(
    hashes: string[],
    add: number | null,
    remove: number | null,
  ): Promise<void>;
  createShelf(name: string): Promise<Shelf>;
  renameGroup(from: string, to: string): Promise<void>;
  /** In a place, the group and the ones below it leave the place. */
  deleteGroup(path: string, subgroups: boolean): Promise<void>;
}

export const libraryOrganizer: Organizer = {
  changeShelves: library.changeShelves,
  createShelf: library.createShelf,
  renameGroup: library.renameGroup,
  deleteGroup: library.deleteGroup,
};

/** Acts on `place`'s own groups. Row ids are the stand-ins of `view`; a
 *  group made here gets one too, so a following add can name it. */
export function placeOrganizer(place: Place, view: PlaceView): Organizer {
  const paths = new Map(view.paths);
  let fresh = -(paths.size + 1);
  const pathOf = (id: number) => {
    const path = paths.get(id);
    if (path === undefined)
      throw new Error(`group ${id} is not in the place ${place.name}`);
    return path;
  };
  const edit = (f: (all: Place[], now: number) => Place[]) => {
    editPlaces((all) => f(all, Date.now()));
    return Promise.resolve();
  };
  return {
    changeShelves: (hashes, add, remove) =>
      edit((all, now) => {
        if (add !== null)
          return addToPlace(
            all,
            place.id,
            { books: hashes },
            now,
            pathOf(add),
            remove === null ? undefined : pathOf(remove),
          );
        if (remove === null) return all;
        return ungroupInPlace(all, place.id, pathOf(remove), hashes, now);
      }),
    createShelf: async (name) => {
      const path = groupPath(name);
      await edit((all, now) => newPlaceGroup(all, place.id, path, now));
      const id = fresh--;
      paths.set(id, path);
      return { id, name: path, createdAt: Date.now(), position: null };
    },
    renameGroup: (from, to) =>
      edit((all, now) => renamePlaceGroup(all, place.id, from, to, now)),
    deleteGroup: (path) =>
      edit((all, now) => removePlaceGroup(all, place.id, path, now)),
  };
}
