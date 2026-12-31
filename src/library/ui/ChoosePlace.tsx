// Add to a place: from a group's menu or with books selected. Picks one of
// the user's places, or names a new one.
import {
  addPlace,
  addToPlace,
  livePlaces,
  type Additions,
  type Place,
} from "../places";
import { editPlaces, getPlaces } from "../placesStore";
import { ChooseOrName } from "./ChooseOrName";

/** Puts books or group copies in the place, making it first when `to` is a
 *  new name. Returns the place's name, for the notice. */
export function putInPlace(to: Place | string, members: Additions) {
  const now = Date.now();
  let id = typeof to === "string" ? null : to.id;
  editPlaces((all) => {
    let next = all;
    if (id === null) {
      next = addPlace(all, to as string, now);
      id = next[next.length - 1].id;
    }
    return addToPlace(next, id, members, now);
  });
  return typeof to === "string" ? to : to.name;
}

export function ChoosePlace({
  leaving,
  onPick,
  onClose,
}: {
  leaving: boolean;
  onPick: (to: Place | string) => void;
  onClose: () => void;
}) {
  return (
    <ChooseOrName
      title="Add to a place"
      icon="books"
      items={livePlaces(getPlaces())}
      newLabel="New place"
      leaving={leaving}
      onPick={onPick}
      onClose={onClose}
    />
  );
}
