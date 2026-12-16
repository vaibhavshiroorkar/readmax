// The user's places in the side menu: their own names for groups they open
// often. Add a place picks a group and names it; holding a place (or
// right-clicking it) renames or removes it.
import { useState, type CSSProperties, type ReactNode } from "react";
import { flatten, type GroupNode } from "../groupTree";
import {
  addPlace,
  loadPlaces,
  removePlace,
  renamePlace,
  resolvePlace,
  savePlaces,
  type Place,
} from "../places";
import type { View } from "../query";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { useHold } from "./useHold";

type Step =
  | { kind: "pick" }
  | { kind: "name"; node: GroupNode }
  | { kind: "menu"; place: Place }
  | { kind: "rename"; place: Place };

/** The place rows for the menu, and their sheets, which sit outside the
 *  sliding menu so it does not carry them. */
export function useSidePlaces(
  tree: GroupNode[],
  view: View,
  onView: (view: View) => void,
): { rows: ReactNode; sheets: ReactNode; paths: string[] } {
  const [places, setPlaces] = useState(loadPlaces);
  const [step, setStep] = useState<Step | null>(null);
  const sheet = usePresence(step);
  const hold = useHold();
  const close = () => setStep(null);
  const change = (next: Place[]) => {
    setPlaces(next);
    savePlaces(next);
    close();
  };

  const paths: string[] = [];
  const rows = places.map((place) => {
    const node = resolvePlace(place, tree);
    if (!node) return null;
    paths.push(node.path);
    const menu = () => setStep({ kind: "menu", place });
    return (
      <li key={place.id}>
        <button
          className="side-item"
          aria-current={
            view.kind === "group" && view.path === node.path
              ? "page"
              : undefined
          }
          onClick={() => onView({ kind: "group", path: node.path })}
          {...hold(menu)}
        >
          <Icon name="shelf" />
          <span className="side-label">{place.name}</span>
        </button>
      </li>
    );
  });
  rows.push(
    <li key="add">
      <button
        className="side-item side-add"
        onClick={() => setStep({ kind: "pick" })}
      >
        <Icon name="plus" />
        <span className="side-label">Add a place</span>
      </button>
    </li>,
  );

  const s = sheet.shown;
  const leaving = sheet.leaving;
  const sheets = s && (
    <>
      {s.kind === "pick" && (
        <Sheet
          title="Add a place"
          onClose={close}
          leaving={leaving}
          tall={flatten(tree).length > 5}
        >
          {flatten(tree).map((g) => (
            <button
              key={g.path}
              className="sheet-option group-depth"
              style={{ "--depth": g.depth } as CSSProperties}
              onClick={() => setStep({ kind: "name", node: g })}
            >
              <Icon name="shelf" size={24} />
              <span>{g.name}</span>
            </button>
          ))}
          {tree.length === 0 && (
            <p className="hint">
              A place opens one of your groups. Make a group first.
            </p>
          )}
        </Sheet>
      )}
      {s.kind === "name" && (
        <Sheet title="Name the place" onClose={close} leaving={leaving}>
          <NameForm
            initial={s.node.name}
            action="Add"
            onName={(name) => change(addPlace(places, s.node, name))}
          />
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
            onClick={() => change(removePlace(places, s.place.id))}
          >
            <Icon name="close" size={24} />
            <span>Remove from the menu</span>
          </button>
        </Sheet>
      )}
      {s.kind === "rename" && (
        <Sheet title="Rename place" onClose={close} leaving={leaving}>
          <NameForm
            initial={s.place.name}
            action="Rename"
            onName={(name) => change(renamePlace(places, s.place.id, name))}
          />
        </Sheet>
      )}
    </>
  );
  return { rows, sheets, paths };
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
        enterKeyHint="done"
        onChange={(e) => setTyped(e.target.value)}
      />
      <button className="primary" type="submit" disabled={!name}>
        {action}
      </button>
    </form>
  );
}
