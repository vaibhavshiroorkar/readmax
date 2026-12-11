import type { BookEntry } from "../books";
import { displayTitle, type SeriesGroup } from "../query";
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

function subtitle(b: BookEntry, row: boolean): string | null {
  if (b.copies === 0) return "File missing";
  if (row && b.progress !== null)
    return `${Math.round(b.progress * 100)}% read`;
  if (b.series && b.seriesIndex !== null) return `${b.series} ${b.seriesIndex}`;
  return b.author;
}

export function BookGrid({
  books,
  dir,
  onOpen,
  onDetails,
  variant = "grid",
}: {
  books: BookEntry[];
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  /** "row": one line of larger covers, for Continue reading. */
  variant?: "grid" | "row";
}) {
  const row = variant === "row";
  return (
    <ul className={row ? "row" : "grid"}>
      {books.map((b) => (
        <li
          key={b.hash}
          className={b.copies === 0 ? "book book-missing" : "book"}
        >
          <button
            className="book-cover"
            onClick={() => (b.copies === 0 ? onDetails(b) : onOpen(b))}
            onContextMenu={(e) => {
              e.preventDefault();
              onDetails(b);
            }}
            aria-label={`Open ${displayTitle(b)}`}
          >
            <Cover book={b} dir={dir} />
            <Progress value={b.progress} />
          </button>
          <button className="book-text" onClick={() => onDetails(b)}>
            <span className="book-title">{displayTitle(b)}</span>
            {subtitle(b, row) && (
              <span className="book-sub">{subtitle(b, row)}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SeriesGrid({
  groups,
  dir,
  onPick,
}: {
  groups: SeriesGroup[];
  dir: string;
  onPick: (name: string) => void;
}) {
  return (
    <ul className="grid">
      {groups.map((g) => (
        <li key={g.name} className="book series">
          <button
            className="book-cover series-stack"
            onClick={() => onPick(g.name)}
          >
            <Cover book={g.lead} dir={dir} />
          </button>
          <button className="book-text" onClick={() => onPick(g.name)}>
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
