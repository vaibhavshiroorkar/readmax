// The sheets My files opens: a name, a delete to confirm, what to add, how
// to sort, and where to move.
import { useEffect, useState } from "react";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { Sheet } from "../../ui/Sheet";
import { logFailure } from "../../util/log";
import { listFolder, locations, type Location } from "./api";
import { locationName, SORT_LABELS, type Sort, type SortKey } from "./model";

/** A file or folder name. A file's name starts selected up to its
 *  extension, so typing keeps ".epub". */
export function NameSheet({
  title,
  initial,
  action,
  leaving,
  onName,
  onClose,
}: {
  title: string;
  initial: string;
  action: string;
  leaving: boolean;
  onName: (name: string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState(initial);
  const name = typed.trim();
  return (
    <Sheet title={title} onClose={onClose} leaving={leaving}>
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
          aria-label="Name"
          enterKeyHint="done"
          onFocus={(e) => {
            const dot = initial.lastIndexOf(".");
            e.target.setSelectionRange(0, dot > 0 ? dot : initial.length);
          }}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button className="primary" type="submit" disabled={!name}>
          {action}
        </button>
      </form>
    </Sheet>
  );
}

/** A library folder's options at the top of My files. */
export function FolderSheet({
  name,
  leaving,
  onMain,
  onClose,
}: {
  name: string;
  leaving: boolean;
  onMain: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={name} onClose={onClose} leaving={leaving}>
      <button className="sheet-option" onClick={onMain}>
        <Icon name="check" size={24} />
        <span>
          Set as main folder
          <small>
            Downloads, synced books and books you open are saved here from now
            on. Books stay where they are.
          </small>
        </span>
      </button>
    </Sheet>
  );
}

export function DeleteSheet({
  count,
  books,
  leaving,
  onDelete,
  onClose,
}: {
  count: number;
  /** Books or folders among them: their books may leave the library. */
  books: boolean;
  leaving: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  const one = count === 1;
  const what = one ? "this item" : `these ${count} items`;
  const fate = isAndroid
    ? `${one ? "It is" : "They are"} deleted from this phone for good.`
    : `${one ? "It goes" : "They go"} to the Recycle Bin.`;
  return (
    <Sheet title={`Delete ${what}?`} onClose={onClose} leaving={leaving}>
      <p className="hint">
        {fate}
        {books &&
          " A book whose last copy this is leaves your library on every device."}
      </p>
      <div className="sheet-actions">
        <button onClick={onClose}>Cancel</button>
        <button className="danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </Sheet>
  );
}

export function AddSheet({
  leaving,
  onAddFiles,
  onNewFolder,
  onClose,
}: {
  leaving: boolean;
  onAddFiles: () => void;
  onNewFolder: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Add to this folder" onClose={onClose} leaving={leaving}>
      <button className="sheet-option" onClick={onAddFiles}>
        <Icon name="file" size={24} />
        <span>
          Add files
          <small>Copies books into this folder. The originals stay.</small>
        </span>
      </button>
      <button className="sheet-option" onClick={onNewFolder}>
        <Icon name="folder" size={24} />
        <span>New folder</span>
      </button>
    </Sheet>
  );
}

/** Size, date and progress start biggest or newest first. */
export function nextSort(sort: Sort, key: SortKey): Sort {
  if (sort.key === key) return { key, desc: !sort.desc };
  return { key, desc: key === "size" || key === "modified" || key === "read" };
}

export function SortSheet({
  sort,
  leaving,
  onSort,
  onClose,
}: {
  sort: Sort;
  leaving: boolean;
  onSort: (sort: Sort) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Sort by" onClose={onClose} leaving={leaving}>
      {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
        <button
          key={key}
          className="sheet-option"
          aria-pressed={sort.key === key}
          onClick={() => onSort(nextSort(sort, key))}
        >
          <Icon name={sort.key === key ? "check" : "sort"} size={24} />
          <span>
            {SORT_LABELS[key]}
            {sort.key === key && (
              <small>{sort.desc ? "Descending" : "Ascending"}</small>
            )}
          </span>
        </button>
      ))}
    </Sheet>
  );
}

interface Spot {
  folderId: number;
  trail: { id: string; name: string }[];
}

/** Picks a folder to move into: the library folders, then their folders. */
export function MoveSheet({
  count,
  from,
  moving,
  leaving,
  onMove,
  onClose,
}: {
  count: number;
  /** The folder the items are in now. */
  from: string;
  /** The items themselves: a folder cannot go inside itself. */
  moving: string[];
  leaving: boolean;
  onMove: (folderId: number, dir: string) => void;
  onClose: () => void;
}) {
  const [spot, setSpotState] = useState<Spot | null>(null);
  const [tops, setTops] = useState<Location[] | null>(null);
  const [dirs, setDirs] = useState<{ id: string; name: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const here = spot?.trail[spot.trail.length - 1] ?? null;
  const setSpot = (next: Spot | null) => {
    setError(null);
    setDirs(null);
    setSpotState(next);
  };

  useEffect(() => {
    let alive = true;
    const load = spot
      ? listFolder(spot.folderId, here!.id).then((items) => {
          if (alive)
            setDirs(
              items
                .filter((i) => i.isDir && !moving.includes(i.id))
                .sort((a, b) => a.name.localeCompare(b.name)),
            );
        })
      : locations().then((l) => {
          if (alive) setTops(l.folders);
        });
    load.catch((e: unknown) => {
      if (alive) setError(logFailure("FILES_MOVE_BROWSE", e));
    });
    return () => {
      alive = false;
    };
  }, [spot, here, moving]);

  const what = count === 1 ? "1 item" : `${count} items`;
  return (
    <Sheet title={`Move ${what} to`} onClose={onClose} leaving={leaving} tall>
      {spot && (
        <>
          <p className="hint">In {here!.name}</p>
          <button
            className="sheet-option"
            onClick={() =>
              setSpot(
                spot.trail.length > 1
                  ? { ...spot, trail: spot.trail.slice(0, -1) }
                  : null,
              )
            }
          >
            <Icon name="up" size={24} />
            <span>
              {spot.trail.length > 1
                ? spot.trail[spot.trail.length - 2].name
                : "Library folders"}
              <small>Up one level</small>
            </span>
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {!spot &&
        tops?.map((top) => (
          <button
            key={top.folderId}
            className="sheet-option"
            onClick={() =>
              setSpot({
                folderId: top.folderId,
                trail: [{ id: top.path, name: locationName(top.path) }],
              })
            }
          >
            <Icon name="folder" size={24} />
            <span>{locationName(top.path)}</span>
          </button>
        ))}
      {spot &&
        dirs?.map((dir) => (
          <button
            key={dir.id}
            className="sheet-option"
            onClick={() => setSpot({ ...spot, trail: [...spot.trail, dir] })}
          >
            <Icon name="folder" size={24} />
            <span>{dir.name}</span>
          </button>
        ))}
      {spot && dirs?.length === 0 && <p className="hint">No folders here.</p>}
      <div className="sheet-actions">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          disabled={!spot || here!.id === from}
          onClick={() => spot && onMove(spot.folderId, here!.id)}
        >
          Move here
        </button>
      </div>
    </Sheet>
  );
}
