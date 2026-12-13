import type { BookEntry } from "../books";
import { keyPath, type BookGroup } from "../grouping";
import { displayTitle } from "../query";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { Cover } from "./Cover";
import { useHold } from "./useHold";

function Progress({ value }: { value: number | null }) {
  if (value === null || value <= 0) return null;
  const pct = Math.round(value * 100);
  return (
    <div
      className="progress"
      title={`${pct}% read`}
      aria-label={`${pct}% read`}
    >
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

function subtitle(b: BookEntry): string | null {
  if (b.copies === 0) return "File missing";
  if (b.series && b.seriesIndex !== null) return `${b.series} ${b.seriesIndex}`;
  return b.author;
}

type Modifiers = { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };

export function BookGrid({
  books,
  dir,
  onOpen,
  onDetails,
  selected,
  onSelect,
  longPressDrags = false,
}: {
  books: BookEntry[];
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  /** On the phone a long-press lifts the book to drag (useBookDrag), and
   *  selects only if it does not move. */
  longPressDrags?: boolean;
  /** Books picked for a group action. Any picked: a tap toggles a book. */
  selected?: ReadonlySet<string>;
  /** Starts or changes a selection. `range` is this grid's order, for a
   *  Shift-click; null toggles one book. */
  onSelect?: (b: BookEntry, range: string[] | null) => void;
}) {
  const selecting = (selected?.size ?? 0) > 0;
  const order = () => books.map((x) => x.hash);
  /** True when the click selected rather than opened. On the PC, Ctrl or
   *  Shift starts selecting; once started, any tap toggles. */
  const select = (b: BookEntry, e: Modifiers): boolean => {
    if (!onSelect || !(selecting || e.ctrlKey || e.metaKey || e.shiftKey))
      return false;
    onSelect(b, e.shiftKey ? order() : null);
    return true;
  };
  return (
    <ul className="grid">
      {books.map((b) => (
        <li
          key={b.hash}
          className={b.copies === 0 ? "book book-missing" : "book"}
          data-selected={selected?.has(b.hash) || undefined}
          data-book={b.hash}
        >
          <button
            className="book-cover"
            onClick={(e) => {
              if (select(b, e)) return;
              if (b.copies === 0) onDetails(b);
              else onOpen(b);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              // A long-press on the phone selects; a right-click on the PC
              // shows the details.
              if (!onSelect || !isAndroid) onDetails(b);
              else if (!longPressDrags) onSelect(b, null);
            }}
            aria-label={
              selecting
                ? `Select ${displayTitle(b)}`
                : `Open ${displayTitle(b)}`
            }
            aria-pressed={selecting ? selected?.has(b.hash) : undefined}
          >
            <Cover book={b} dir={dir} />
            <Progress value={b.progress} />
            <span className="book-check" aria-hidden="true">
              <Icon name="check" size={18} />
            </span>
          </button>
          {!selecting && (
            <button
              className="book-details-btn"
              aria-label={`Book details for ${displayTitle(b)}`}
              title="Book details"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onDetails(b)}
            >
              <Icon name="info" size={20} />
            </button>
          )}
          <button
            className="book-text"
            onClick={(e) => {
              if (!select(b, e)) onDetails(b);
            }}
          >
            <span className="book-title">{displayTitle(b)}</span>
            {subtitle(b) && <span className="book-sub">{subtitle(b)}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function GroupGrid({
  groups,
  dir,
  onPick,
  onMenu,
}: {
  groups: BookGroup[];
  dir: string;
  onPick: (group: BookGroup) => void;
  /** Long-press or right-click: the group's options (your own groups). */
  onMenu?: (group: BookGroup) => void;
}) {
  const hold = useHold();
  const menu = (g: BookGroup) => (onMenu ? hold(() => onMenu(g)) : {});
  return (
    <ul className="grid">
      {groups.map((g) => (
        <li
          key={g.key}
          className="book series"
          // Your own groups take dropped books (useBookDrag).
          data-group={g.key.startsWith("group:") ? keyPath(g.key) : undefined}
        >
          <button
            className="book-cover series-stack"
            onClick={() => onPick(g)}
            {...menu(g)}
          >
            <Cover book={g.lead} dir={dir} />
          </button>
          <button className="book-text" onClick={() => onPick(g)} {...menu(g)}>
            <span className="book-title">{g.name}</span>
            <span className="book-sub">
              {g.books.length} {g.books.length === 1 ? "book" : "books"}
              {g.read > 0 && `, ${g.read} read`}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
