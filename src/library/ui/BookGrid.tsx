import type { BookEntry } from "../books";
import type { BookGroup } from "../grouping";
import { displayTitle } from "../query";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { Cover } from "./Cover";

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
  variant = "grid",
}: {
  books: BookEntry[];
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  /** Books picked for a group action. Any picked: a tap toggles a book. */
  selected?: ReadonlySet<string>;
  /** Starts or changes a selection. `range` is this grid's order, for a
   *  Shift-click; null toggles one book. */
  onSelect?: (b: BookEntry, range: string[] | null) => void;
  /** "row": cards with progress, for Continue reading. */
  variant?: "grid" | "row";
}) {
  const row = variant === "row";
  if (row)
    return (
      <ContinueRow
        books={books}
        dir={dir}
        onOpen={onOpen}
        onDetails={onDetails}
      />
    );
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
              if (onSelect && isAndroid) onSelect(b, null);
              else onDetails(b);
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

/** Books in progress: a card each, with how far you got. */
function ContinueRow({
  books,
  dir,
  onOpen,
  onDetails,
}: {
  books: BookEntry[];
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
}) {
  return (
    <ul className="continue-row">
      {books.map((b) => {
        const pct = Math.round((b.progress ?? 0) * 100);
        return (
          <li key={b.hash}>
            <button
              className="continue-card"
              onClick={() => onOpen(b)}
              onContextMenu={(e) => {
                e.preventDefault();
                onDetails(b);
              }}
              aria-label={`Continue ${displayTitle(b)}, ${pct}% read`}
            >
              <Cover book={b} dir={dir} />
              <span className="continue-text">
                <span className="book-title">{displayTitle(b)}</span>
                {b.author && <span className="book-sub">{b.author}</span>}
                <span className="continue-progress">
                  <span className="continue-bar">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                  {pct}%
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** One tile per group: the lead book's cover on a stack, the name, counts. */
export function GroupGrid({
  groups,
  dir,
  onPick,
}: {
  groups: BookGroup[];
  dir: string;
  onPick: (group: BookGroup) => void;
}) {
  return (
    <ul className="grid">
      {groups.map((g) => (
        <li key={g.key} className="book series">
          <button className="book-cover series-stack" onClick={() => onPick(g)}>
            <Cover book={g.lead} dir={dir} />
          </button>
          <button className="book-text" onClick={() => onPick(g)}>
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
