// While books are selected: the count and Select all on top, the group
// actions at the bottom, and the picker for the target group.
import { useEffect, useState } from "react";
import { changeShelves, createShelf, type Shelf } from "../library";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { useBackLayer } from "../../ui/useBackLayer";
import { GroupPicker } from "./GroupPicker";

type Picking = "add" | "move";

const books = (n: number) => (n === 1 ? "1 book" : `${n} books`);

export function SelectionBar({
  hashes,
  visible,
  shelf,
  shelves,
  onSelectAll,
  onCancel,
  run,
}: {
  /** The selected books that are still in the library. */
  hashes: string[];
  /** The books on screen, for Select all. */
  visible: string[];
  /** The group being shown, when it is one of the user's groups. */
  shelf: Shelf | null;
  shelves: Shelf[];
  onSelectAll: () => void;
  onCancel: () => void;
  /** Applies a change, reloads the library, ends selecting, says `done`. */
  run: (change: () => Promise<void>, done: string) => void;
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
      </div>
      {sheet.shown && (
        <GroupPicker
          title={sheet.shown === "move" ? "Move to group" : "Add to group"}
          shelves={
            sheet.shown === "move"
              ? shelves.filter((s) => s.id !== shelf?.id)
              : shelves
          }
          leaving={sheet.leaving}
          onPick={(s) =>
            apply(sheet.shown ?? "add", s.name, () => Promise.resolve(s.id))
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
