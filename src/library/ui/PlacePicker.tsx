// From your library: ticks books, in a place or a group, and for a place
// also library groups to copy in. Books start with the spot's own ticked,
// so the same sheet adds and takes out; a ticked group is copied as it is
// now and becomes the place's own (places.ts).
import { useMemo, useState, type CSSProperties } from "react";
import type { BookEntry } from "../books";
import { flatten, type GroupNode } from "../groupTree";
import { copyGroup, type PlaceGroup } from "../places";
import { booksFor, displayTitle } from "../query";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import "./groups.css";

/** A long library lists this many books until the filter narrows it. */
const BOOKS_SHOWN = 100;

export function PlacePicker({
  title,
  initial,
  tree,
  books,
  leaving,
  onDone,
  onClose,
}: {
  title: string;
  /** The books ticked at the start: the ones already there. */
  initial: string[];
  /** Library groups to offer for copying; null offers books only. */
  tree: GroupNode[] | null;
  books: BookEntry[];
  leaving: boolean;
  onDone: (fill: { books: string[]; folders: PlaceGroup[] }) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [groups, setGroups] = useState(() => new Set<string>());
  const [picked, setPicked] = useState(() => new Set(initial));
  const filter = typed.trim().toLowerCase();
  const nodes = flatten(tree ?? []).filter(
    (g) => !filter || g.path.toLowerCase().includes(filter),
  );
  const sorted = useMemo(
    () => booksFor(books, { kind: "all" }, "", "title"),
    [books],
  );
  const matching = filter
    ? booksFor(sorted, { kind: "all" }, typed, "title")
    : sorted;

  const toggle = <T,>(set: Set<T>, value: T) => {
    const next = new Set(set);
    if (!next.delete(value)) next.add(value);
    return next;
  };

  function done() {
    onDone({
      folders: flatten(tree ?? [])
        .filter((g) => groups.has(g.path.toLowerCase()))
        .flatMap((g) => copyGroup(g, books)),
      books: sorted.map((b) => b.hash).filter((h) => picked.has(h)),
    });
  }

  return (
    <Sheet title={title} onClose={onClose} leaving={leaving} tall>
      <div className="place-pick-head">
        <input
          className="group-filter"
          value={typed}
          placeholder={tree ? "Find a group or book" : "Find a book"}
          aria-label={tree ? "Find a group or book" : "Find a book"}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button className="primary" onClick={done}>
          Done
        </button>
      </div>
      {nodes.length > 0 && <p className="sheet-label">Groups</p>}
      {nodes.map((g) => {
        const on = groups.has(g.path.toLowerCase());
        return (
          <button
            key={g.path}
            className="sheet-option group-depth"
            style={{ "--depth": filter ? 0 : g.depth } as CSSProperties}
            aria-pressed={on}
            onClick={() => setGroups((s) => toggle(s, g.path.toLowerCase()))}
          >
            <Icon name={on ? "check" : "shelf"} size={24} />
            <span>{filter ? g.path : g.name}</span>
          </button>
        );
      })}
      {matching.length > 0 && <p className="sheet-label">Books</p>}
      {matching.slice(0, BOOKS_SHOWN).map((b) => {
        const on = picked.has(b.hash);
        return (
          <button
            key={b.hash}
            className="sheet-option"
            aria-pressed={on}
            onClick={() => setPicked((s) => toggle(s, b.hash))}
          >
            <Icon name={on ? "check" : "books"} size={24} />
            <span>{displayTitle(b)}</span>
          </button>
        );
      })}
      {matching.length > BOOKS_SHOWN && (
        <p className="hint">
          {matching.length - BOOKS_SHOWN} more books. Type to find one.
        </p>
      )}
      {nodes.length === 0 && matching.length === 0 && (
        <p className="hint">Nothing matches.</p>
      )}
    </Sheet>
  );
}
