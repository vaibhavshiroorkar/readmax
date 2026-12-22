// The user's places in the side menu: sub-libraries they name and fill
// with groups and books from the library (places.ts). Customize, below them,
// adds a place, puts them in order, and opens the options of each: rename,
// icon, delete. Holding a place (or right-clicking it) opens those too.
import { useState, type ReactNode } from "react";
import {
  addPlace,
  deletePlace,
  livePlaces,
  orderPlaces,
  renamePlace,
  setPlaceIcon,
  type Place,
} from "../places";
import { editPlaces, getPlaces, usePlaces } from "../placesStore";
import type { View } from "../query";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { IconChoice, PlaceList } from "./CustomizePlaces";
import { placeIcon } from "./placeIcons";
import { useHold } from "./useHold";

/** `listed`: opened from the Customize list, so it goes back there. */
type Step =
  | { kind: "customize" }
  | { kind: "name" }
  | { kind: "menu" | "rename" | "icon"; place: Place; listed: boolean };

/** The id of the place on screen, also while one of its groups is open. */
export function placeOnScreen(view: View): string | null {
  if (view.kind === "place") return view.id;
  if (view.kind === "group") return view.place ?? null;
  return null;
}

/** The place rows for the menu, and their sheets, which sit outside the
 *  sliding menu so it does not carry them. */
export function useSidePlaces(
  view: View,
  onView: (view: View) => void,
): { rows: ReactNode; sheets: ReactNode } {
  const places = livePlaces(usePlaces());
  const [step, setStep] = useState<Step | null>(null);
  const sheet = usePresence(step);
  const hold = useHold();
  const close = () => setStep(null);
  /** Done with one place: back to the list it was opened from, if any. */
  const done = (from: { listed: boolean }) =>
    setStep(from.listed ? { kind: "customize" } : null);
  const here = placeOnScreen(view);

  const rows = places.map((place) => (
    <li key={place.id}>
      <button
        className="side-item"
        aria-current={here === place.id ? "page" : undefined}
        onClick={() => onView({ kind: "place", id: place.id })}
        {...hold(() => setStep({ kind: "menu", place, listed: false }))}
      >
        <Icon name={placeIcon(place)} />
        <span className="side-label">{place.name}</span>
      </button>
    </li>
  ));
  rows.push(
    <li key="customize">
      <button
        className="side-item side-customize"
        onClick={() => setStep({ kind: "customize" })}
      >
        <Icon name="edit" />
        <span className="side-label">Customize</span>
      </button>
    </li>,
  );

  /** Makes the place and opens it, empty, ready to fill. */
  function add(name: string) {
    close();
    const before = new Set(getPlaces().map((p) => p.id));
    editPlaces((all) => addPlace(all, name, Date.now()));
    const made = getPlaces().find((p) => !before.has(p.id));
    if (made) onView({ kind: "place", id: made.id });
  }

  const s = sheet.shown;
  const leaving = sheet.leaving;
  const sheets = s && (
    <>
      {s.kind === "customize" && (
        <Sheet title="Customize places" onClose={close} leaving={leaving}>
          {places.length > 0 && (
            <PlaceList
              places={places}
              onOrder={(ids) =>
                editPlaces((all) => orderPlaces(all, ids, Date.now()))
              }
              onOptions={(place) =>
                setStep({ kind: "menu", place, listed: true })
              }
            />
          )}
          <button
            className="sheet-option"
            onClick={() => setStep({ kind: "name" })}
          >
            <Icon name="plus" size={24} />
            <span>
              Add a place
              {places.length === 0 && (
                <small>Your own library inside the library.</small>
              )}
            </span>
          </button>
        </Sheet>
      )}
      {s.kind === "name" && (
        <Sheet title="Add a place" onClose={close} leaving={leaving}>
          <p className="hint">
            Your own library inside the library, like Anime or Self help. Fill
            it with groups and books; All books still shows everything.
          </p>
          <NameForm initial="" action="Add" onName={add} />
        </Sheet>
      )}
      {s.kind === "menu" && (
        <Sheet title={s.place.name} onClose={() => done(s)} leaving={leaving}>
          <button
            className="sheet-option"
            onClick={() => setStep({ ...s, kind: "rename" })}
          >
            <Icon name="text" size={24} />
            <span>Rename</span>
          </button>
          <button
            className="sheet-option"
            onClick={() => setStep({ ...s, kind: "icon" })}
          >
            <Icon name={placeIcon(s.place)} size={24} />
            <span>Change icon</span>
          </button>
          <button
            className="sheet-option"
            onClick={() => {
              done(s);
              editPlaces((all) => deletePlace(all, s.place.id, Date.now()));
              if (here === s.place.id) onView({ kind: "all" });
            }}
          >
            <Icon name="close" size={24} />
            <span>
              Delete place
              <small>
                Its own groups go with it. The books stay in your library.
              </small>
            </span>
          </button>
        </Sheet>
      )}
      {s.kind === "rename" && (
        <Sheet title="Rename place" onClose={() => done(s)} leaving={leaving}>
          <NameForm
            initial={s.place.name}
            action="Rename"
            onName={(name) => {
              done(s);
              editPlaces((all) =>
                renamePlace(all, s.place.id, name, Date.now()),
              );
            }}
          />
        </Sheet>
      )}
      {s.kind === "icon" && (
        <Sheet
          title={`Icon for ${s.place.name}`}
          onClose={() => done(s)}
          leaving={leaving}
        >
          <IconChoice
            current={placeIcon(s.place)}
            onIcon={(icon) => {
              done(s);
              editPlaces((all) =>
                setPlaceIcon(all, s.place.id, icon, Date.now()),
              );
            }}
          />
        </Sheet>
      )}
    </>
  );
  return { rows, sheets };
}

/** A name, any text; the text starts selected, so typing replaces it. */
function NameForm({
  initial,
  action,
  onName,
}: {
  initial: string;
  action: string;
  onName: (name: string) => void;
}) {
  const [typed, setTyped] = useState(initial);
  const name = typed.trim();
  return (
    <form
      className="group-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (name) onName(name);
      }}
    >
      <input
        className="group-filter"
        value={typed}
        autoFocus
        onFocus={(e) => e.target.select()}
        aria-label="Place name"
        placeholder="Name"
        enterKeyHint="done"
        onChange={(e) => setTyped(e.target.value)}
      />
      <button className="primary" type="submit" disabled={!name}>
        {action}
      </button>
    </form>
  );
}
