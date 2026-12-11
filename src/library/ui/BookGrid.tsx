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

function subtitle(b: BookEntry): string | null {
  if (b.copies === 0) return "File missing";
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
  return (
    <ul className="grid">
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
