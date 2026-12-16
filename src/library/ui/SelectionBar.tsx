// While books are selected: the count and Select all on top, the group
// actions at the bottom, and the picker for the target group.
import { useEffect, useState } from "react";
import { flatten, type GroupNode } from "../groupTree";
import { changeShelves, createShelf, deleteBook, type Shelf } from "../library";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { Sheet } from "../../ui/Sheet";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { useBackLayer } from "../../ui/useBackLayer";
import { removeFromPlace, type Place } from "../places";
import { editPlaces } from "../placesStore";
import { ChoosePlace, putInPlace } from "./ChoosePlace";
import { GroupPicker } from "./GroupPicker";

type Picking = "add" | "move" | "place" | "remove";

const books = (n: number) => (n === 1 ? "1 book" : `${n} books`);

export function SelectionBar({
  hashes,
  visible,
  shelf,
  tree,
  onSelectAll,
  onCancel,
  run,
  place,
  say,
}: {
  /** The selected books that are still in the library. */
  hashes: string[];
  /** The books on screen, for Select all. */
  visible: string[];
  /** The group being shown, when it is one of the user's groups with a row
   *  of its own (an implied parent holds no books directly). */
  shelf: Shelf | null;
  tree: GroupNode[];
  onSelectAll: () => void;
  onCancel: () => void;
  /** Applies a change, reloads the library, ends selecting, says `done`. */
  run: (change: () => Promise<void>, done: string) => void;
  /** The place on screen: its books can be taken out of it. */
  place: Place | null;
  /** Says what a change to a place did and ends selecting. */
  say: (text: string) => void;
}) {
  const [picking, setPicking] = useState<Picking | null>(null);
  const sheet = usePresence(picking);
  useBackLayer(true, onCancel);
  useEffect(() => {
    if (picking) return; // The picker's own Escape closes only the picker.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, onCancel]);

  const n = books(hashes.length);
  const chosen = new Set(hashes);
  const all = visible.every((h) => chosen.has(h));

  /** Adds to the target group, or moves there from this one. `target`
   *  resolves to its id, after making the group when it is new. */
  function apply(how: Picking, name: string, target: () => Promise<number>) {
    setPicking(null);
    const from = how === "move" ? (shelf?.id ?? null) : null;
    run(
      async () => changeShelves(hashes, await target(), from),
      `${how === "move" ? "Moved" : "Added"} ${n} to ${name}.`,
    );
  }

  /** One at a time: each delete takes the store's lock anyway. */
  function remove() {
    setPicking(null);
    run(async () => {
      for (const hash of hashes) await deleteBook(hash);
      bookSyncSoon();
    }, `Removed ${n}.`);
  }

  return (
    <>
      <header className="appbar select-bar">
        <button
          className="icon-btn"
          aria-label="Stop selecting"
          onClick={onCancel}
        >
          <Icon name="close" size={24} />
        </button>
        <h1>{hashes.length} selected</h1>
        {!all && (
          <button className="chip" onClick={onSelectAll}>
            Select all
          </button>
        )}
      </header>
      <div
        className="select-actions"
        role="toolbar"
        aria-label="Selected books"
      >
        <button onClick={() => setPicking("add")}>Add to group</button>
        <button onClick={() => setPicking("place")}>Add to a place</button>
        {place && hashes.some((h) => place.books.includes(h)) && (
          <button
            onClick={() => {
              editPlaces((all) =>
                removeFromPlace(all, place.id, { books: hashes }, Date.now()),
              );
              say(`Took ${n} out of ${place.name}.`);
            }}
          >
            Remove from {place.name}
          </button>
        )}
        {shelf && (
          <>
            <button onClick={() => setPicking("move")}>Move to group</button>
            <button
              onClick={() =>
                run(
                  () => changeShelves(hashes, null, shelf.id),
                  `Removed ${n} from ${shelf.name}.`,
                )
              }
            >
              Remove from this group
            </button>
          </>
        )}
        <button className="danger" onClick={() => setPicking("remove")}>
          Remove from library
        </button>
      </div>
      {sheet.shown === "place" && (
        <ChoosePlace
          leaving={sheet.leaving}
          onClose={() => setPicking(null)}
          onPick={(to) => {
            setPicking(null);
            say(`Added ${n} to ${putInPlace(to, { books: hashes })}.`);
          }}
        />
      )}
      {sheet.shown === "remove" && (
        <Sheet
          title="Remove from library"
          onClose={() => setPicking(null)}
          leaving={sheet.leaving}
        >
          <p className="hint">
            {hashes.length === 1
              ? "Remove this book and its reading progress from Readmax?"
              : `Remove these ${n} and their reading progress from Readmax?`}{" "}
            Your files stay on your device.
          </p>
          <div className="sheet-actions">
            <button autoFocus onClick={() => setPicking(null)}>
              Cancel
            </button>
            <button className="danger" onClick={remove}>
              Remove {n}
            </button>
          </div>
        </Sheet>
      )}
      {sheet.shown && sheet.shown !== "place" && sheet.shown !== "remove" && (
        <GroupPicker
          title={sheet.shown === "move" ? "Move to group" : "Add to group"}
          nodes={flatten(tree).filter(
            (g) => sheet.shown !== "move" || g.shelf?.id !== shelf?.id,
          )}
          leaving={sheet.leaving}
          onPick={(g) =>
            apply(sheet.shown ?? "add", g.path, async () =>
              // A parent implied by its subgroups gets its own row now.
              g.shelf ? g.shelf.id : (await createShelf(g.path)).id,
            )
          }
          onCreate={(name) =>
            apply(
              sheet.shown ?? "add",
              name,
              async () => (await createShelf(name)).id,
            )
          }
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
