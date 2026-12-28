import { useRef, type ReactNode } from "react";
import type { BookEntry, ReadMark } from "../books";
import type { CoverDirs } from "../library";
import { displayTitle } from "../query";
import { STATUS_LABELS } from "../status";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { Cover } from "./Cover";
import { useGridMotion } from "./gridMotion";

/** A ribbon along the cover's foot and the percent read above it. Nothing
 *  for a book never opened. */
function Progress({ value }: { value: number | null }) {
  if (value === null || value <= 0) return null;
  // A book just opened still shows 1%, so started never reads as unread.
  const pct = Math.max(1, Math.round(value * 100));
  return (
    <>
      <span className="progress-pct" aria-hidden="true">
        {pct}%
      </span>
      <div
        className="progress"
        title={`${pct}% read`}
        aria-label={`${pct}% read`}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </>
  );
}

/** A mark set by hand, in the percent's place: a tile shows one or the
 *  other, never both. */
function Mark({ mark }: { mark: ReadMark }) {
  const label = STATUS_LABELS[mark];
  return (
    <span className="read-mark" role="img" title={label} aria-label={label}>
      <Icon name={mark === "finished" ? "check" : "clock"} size={14} />
    </span>
  );
}

/** In the corner away from the mark and the percent: a book can have both. */
function Heart() {
  return (
    <span
      className="fav-heart"
      role="img"
      title="Favourite"
      aria-label="Favourite"
    >
      <Icon name="heart" size={14} />
    </span>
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
  order,
  onSelect,
  longPressDrags = false,
  lead,
  showProgress = true,
}: {
  books: BookEntry[];
  /** Items before the books: the group tiles. */
  lead?: ReactNode;
  dir: CoverDirs;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  /** On the phone a long-press lifts the book to drag (useBookDrag), and
   *  selects only if it does not move. */
  longPressDrags?: boolean;
  /** Books picked for a group action. Any picked: a tap toggles a book. */
  selected: ReadonlySet<string>;
  order: string[];
  /** Starts or changes a selection. `range` is this grid's order, for a
   *  Shift-click; null toggles one book. */
  onSelect?: (b: BookEntry, range: string[] | null) => void;
  /** The percent read on each started book (the library view's setting).
   *  Marks set by hand always show. */
  showProgress?: boolean;
}) {
  const selecting = selected.size > 0;
  const grid = useRef<HTMLUListElement>(null);
  useGridMotion(grid);
  /** True when the click selected rather than opened. On the PC, Ctrl or
   *  Shift starts selecting; once started, any tap toggles. */
  const select = (b: BookEntry, e: Modifiers): boolean => {
    if (!onSelect || !(selecting || e.ctrlKey || e.metaKey || e.shiftKey))
      return false;
    onSelect(b, e.shiftKey ? order : null);
    return true;
  };
  return (
    <ul className="grid" ref={grid}>
      {lead}
      {books.map((b) => (
        <li
          key={b.hash}
          className={b.copies === 0 ? "book book-missing" : "book"}
          data-selected={selected?.has(b.hash) || undefined}
          data-book={b.hash}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!onSelect) return onDetails(b);
            // The drag handler selects after a stationary touch hold.
            const touch =
              isAndroid ||
              (e.nativeEvent as PointerEvent).pointerType === "touch";
            if (touch && longPressDrags) return;
            if (!selected.has(b.hash)) onSelect(b, null);
          }}
        >
          <button
            className="book-cover"
            onClick={(e) => {
              if (select(b, e)) return;
              if (b.copies === 0) onDetails(b);
              else onOpen(b);
            }}
            aria-label={
              selecting
                ? `Select ${displayTitle(b)}`
                : `Open ${displayTitle(b)}`
            }
            aria-pressed={selecting ? selected?.has(b.hash) : undefined}
          >
            <Cover book={b} dir={dir} />
            {b.favourite && <Heart />}
            {b.readMark ? (
              <Mark mark={b.readMark} />
            ) : (
              showProgress && <Progress value={b.progress} />
            )}
          </button>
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
