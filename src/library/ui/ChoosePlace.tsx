// Add to a place: from a group's menu or with books selected. Picks one of
// the user's places, or names a new one.
import { useState } from "react";
import {
  addPlace,
  addToPlace,
  livePlaces,
  type Additions,
  type Place,
} from "../places";
import { editPlaces, getPlaces } from "../placesStore";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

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
  const places = livePlaces(getPlaces());
  const [typed, setTyped] = useState("");
  const name = typed.trim();
  return (
    <Sheet
      title="Add to a place"
      onClose={onClose}
      leaving={leaving}
      tall={places.length > 5}
    >
      {places.map((p) => (
        <button key={p.id} className="sheet-option" onClick={() => onPick(p)}>
          <Icon name="books" size={24} />
          <span>{p.name}</span>
        </button>
      ))}
      <form
        className="group-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (name) onPick(name);
        }}
      >
        <input
          className="group-filter"
          value={typed}
          placeholder="New place"
          aria-label="New place"
          enterKeyHint="done"
          onChange={(e) => setTyped(e.target.value)}
        />
        <button className="primary" type="submit" disabled={!name}>
          Add
        </button>
      </form>
    </Sheet>
  );
}
