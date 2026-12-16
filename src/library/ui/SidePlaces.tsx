// The user's places in the side menu: sub-libraries they name and fill
// with groups and books from the library (places.ts). Add a place asks
// for a name and opens the new, empty place; holding a place (or
// right-clicking it) renames or deletes it.
import { useState, type ReactNode } from "react";
import {
  addPlace,
  deletePlace,
  livePlaces,
  renamePlace,
  type Place,
} from "../places";
import { editPlaces, getPlaces, usePlaces } from "../placesStore";
import type { View } from "../query";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { useHold } from "./useHold";

type Step =
  | { kind: "name" }
  | { kind: "menu"; place: Place }
  | { kind: "rename"; place: Place };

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
  const here = placeOnScreen(view);

  const rows = places.map((place) => (
    <li key={place.id}>
      <button
        className="side-item"
        aria-current={here === place.id ? "page" : undefined}
        onClick={() => onView({ kind: "place", id: place.id })}
        {...hold(() => setStep({ kind: "menu", place }))}
      >
        <Icon name="books" />
        <span className="side-label">{place.name}</span>
      </button>
    </li>
  ));
  rows.push(
    <li key="add">
      <button
        className="side-item side-add"
        onClick={() => setStep({ kind: "name" })}
      >
        <Icon name="plus" />
        <span className="side-label">Add a place</span>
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
        <Sheet title={s.place.name} onClose={close} leaving={leaving}>
          <button
            className="sheet-option"
            onClick={() => setStep({ kind: "rename", place: s.place })}
          >
            <Icon name="text" size={24} />
            <span>Rename</span>
          </button>
          <button
            className="sheet-option"
            onClick={() => {
              close();
              editPlaces((all) => deletePlace(all, s.place.id, Date.now()));
              if (here === s.place.id) onView({ kind: "all" });
            }}
          >
            <Icon name="close" size={24} />
            <span>
              Delete place
              <small>Its groups and books stay in your library.</small>
            </span>
          </button>
        </Sheet>
      )}
      {s.kind === "rename" && (
        <Sheet title="Rename place" onClose={close} leaving={leaving}>
          <NameForm
            initial={s.place.name}
            action="Rename"
            onName={(name) => {
              close();
              editPlaces((all) =>
                renamePlace(all, s.place.id, name, Date.now()),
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
