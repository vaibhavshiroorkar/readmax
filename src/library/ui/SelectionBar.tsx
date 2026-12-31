import { useEffect, useState } from "react";
import type { BookEntry, ReadMark } from "../books";
import { FILE_FATE } from "../fileFate";
import { displayTitle } from "../query";
import { flatten, type GroupNode } from "../groupTree";
import {
  deleteBook,
  renameBook,
  setFavourite,
  setReadMark,
  type Shelf,
} from "../library";
import { MARKS, STATUS_LABELS } from "../status";
import type { Organizer } from "../organizer";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { Sheet } from "../../ui/Sheet";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { useBackLayer } from "../../ui/useBackLayer";
import { removeInPlace, type Place } from "../places";
import { editPlaces } from "../placesStore";
import { MAX_NAME, type TierList } from "../../tiers/tiers";
import { ChooseOrName } from "./ChooseOrName";
import { ChoosePlace, putInPlace } from "./ChoosePlace";
import { GroupPicker } from "./GroupPicker";
import { NameForm } from "./GroupSheets";

type Picking =
  | "organize"
  | "rename"
  | "ungroup"
  | "add"
  | "move"
  | "place"
  | "tiers"
  | "remove";

const books = (n: number) => (n === 1 ? "1 book" : `${n} books`);

export function SelectionBar({
  selected,
  onDetails,
  visible,
  shelf,
  tree,
  onSelectAll,
  onCancel,
  run,
  org,
  place,
  path,
  say,
  tierLists,
  onTierList,
}: {
  /** The selected books that are still in the library. */
  selected: BookEntry[];
  onDetails: (hash: string) => void;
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
  /** Where group changes land: the library or the place on screen. */
  org: Organizer;
  /** The place on screen, or the one the group on screen is in: Remove
   *  takes books out of it, never out of the library. */
  place: Place | null;
  /** The group on screen, if one is. */
  path: string | null;
  /** Says what a change to a place did and ends selecting. */
  say: (text: string) => void;
  tierLists: TierList[];
  /** Adds the books to a tier list, or to a new one with this name. */
  onTierList: (to: TierList | string, hashes: string[]) => void;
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

  const hashes = selected.map((b) => b.hash);
  const one = selected.length === 1 ? selected[0] : null;
  const n = books(hashes.length);
  const memberships = new Set(selected.flatMap((b) => b.shelves));
  const groups = flatten(tree).flatMap((g) =>
    g.shelf && memberships.has(g.shelf.id) ? [g.shelf] : [],
  );
  const current =
    shelf && selected.every((b) => b.shelves.includes(shelf.id)) ? shelf : null;
  const direct = current ?? (groups.length === 1 ? groups[0] : null);

  function ungroup(group: Shelf) {
    setPicking(null);
    const members = selected
      .filter((b) => b.shelves.includes(group.id))
      .map((b) => b.hash);
    run(
      () => org.changeShelves(members, null, group.id),
      `Removed ${books(members.length)} from ${group.name}.`,
    );
  }

  const chosen = new Set(hashes);
  const all = visible.every((h) => chosen.has(h));

  /** Adds to the target group, or moves there from this one. `target`
   *  resolves to its id, after making the group when it is new. */
  function apply(how: Picking, name: string, target: () => Promise<number>) {
    setPicking(null);
    const from = how === "move" ? (shelf?.id ?? null) : null;
    run(
      async () => org.changeShelves(hashes, await target(), from),
      `${how === "move" ? "Moved" : "Added"} ${n} to ${name}.`,
    );
  }

  /** Out of the spot on screen in the place: its top level or its group. */
  function removeHere(from: Place) {
    editPlaces((all) => removeInPlace(all, from.id, path, hashes, Date.now()));
    const where = path ? path.slice(path.lastIndexOf("/") + 1) : from.name;
    say(`Took ${n} out of ${where}.`);
  }

  function mark(to: ReadMark | null) {
    setPicking(null);
    run(
      () => setReadMark(hashes, to),
      to ? `Marked ${n} as ${STATUS_LABELS[to]}.` : `Cleared the mark on ${n}.`,
    );
  }

  /** The selected books a change to `on` would change. */
  const toFavourite = (on: boolean) =>
    selected.filter((b) => b.favourite !== on).map((b) => b.hash);

  function favourite(on: boolean) {
    setPicking(null);
    const changed = toFavourite(on);
    const count = books(changed.length);
    run(
      () => setFavourite(changed, on),
      on
        ? `Added ${count} to favourites.`
        : `Removed ${count} from favourites.`,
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
        <button
          className="icon-btn"
          aria-label="More actions"
          title="More actions"
          onClick={() => setPicking("organize")}
        >
          <Icon name="more" size={24} />
        </button>
      </header>
      <div
        className="select-actions"
        role="toolbar"
        aria-label="Selected books"
      >
        {one && <button onClick={() => setPicking("rename")}>Rename</button>}
        <button
          disabled={!direct && groups.length === 0}
          onClick={() => (direct ? ungroup(direct) : setPicking("ungroup"))}
        >
          Ungroup
        </button>
        <button
          className="danger"
          onClick={() => (place ? removeHere(place) : setPicking("remove"))}
        >
          Remove
        </button>
        {one && <button onClick={() => onDetails(one.hash)}>More info</button>}
      </div>
      {sheet.shown === "rename" && one && (
        <Sheet
          title="Rename book"
          leaving={sheet.leaving}
          onClose={() => setPicking(null)}
        >
          <NameForm
            key={one.hash}
            kind="book"
            initial={displayTitle(one)}
            action="Save"
            onName={(title) => {
              setPicking(null);
              run(() => renameBook(one.hash, title), "Book renamed.");
            }}
          />
        </Sheet>
      )}
      {sheet.shown === "ungroup" && (
        <Sheet
          title="Ungroup from"
          leaving={sheet.leaving}
          onClose={() => setPicking(null)}
        >
          {groups.map((group) => (
            <button
              className="sheet-option"
              key={group.id}
              onClick={() => ungroup(group)}
            >
              {group.name}
            </button>
          ))}
        </Sheet>
      )}
      {sheet.shown === "organize" && (
        <Sheet
          title="More actions"
          leaving={sheet.leaving}
          onClose={() => setPicking(null)}
        >
          <button className="sheet-option" onClick={() => setPicking("add")}>
            Add to group
          </button>
          {shelf && (
            <button className="sheet-option" onClick={() => setPicking("move")}>
              Move to group
            </button>
          )}
          <button className="sheet-option" onClick={() => setPicking("place")}>
            Add to a place
          </button>
          <button className="sheet-option" onClick={() => setPicking("tiers")}>
            Add to a tier list
          </button>
          {toFavourite(true).length > 0 && (
            <button className="sheet-option" onClick={() => favourite(true)}>
              Add to favourites
            </button>
          )}
          {toFavourite(false).length > 0 && (
            <button className="sheet-option" onClick={() => favourite(false)}>
              Remove from favourites
            </button>
          )}
          {MARKS.map((m) => (
            <button className="sheet-option" key={m} onClick={() => mark(m)}>
              Mark as {STATUS_LABELS[m]}
            </button>
          ))}
          {selected.some((b) => b.readMark) && (
            <button className="sheet-option" onClick={() => mark(null)}>
              Clear mark
            </button>
          )}
        </Sheet>
      )}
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
      {sheet.shown === "tiers" && (
        <ChooseOrName
          title="Add to a tier list"
          icon="tiers"
          items={tierLists}
          newLabel="New list"
          maxLength={MAX_NAME}
          leaving={sheet.leaving}
          onClose={() => setPicking(null)}
          onPick={(to) => {
            setPicking(null);
            onTierList(to, hashes);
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
            {FILE_FATE}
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
      {(sheet.shown === "add" || sheet.shown === "move") && (
        <GroupPicker
          title={sheet.shown === "move" ? "Move to group" : "Add to group"}
          nodes={flatten(tree).filter(
            (g) => sheet.shown !== "move" || g.shelf?.id !== shelf?.id,
          )}
          leaving={sheet.leaving}
          onPick={(g) =>
            apply(sheet.shown ?? "add", g.path, async () =>
              // A parent implied by its subgroups gets its own row now.
              g.shelf ? g.shelf.id : (await org.createShelf(g.path)).id,
            )
          }
          onCreate={(name) =>
            apply(
              sheet.shown ?? "add",
              name,
              async () => (await org.createShelf(name)).id,
            )
          }
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
