// Search inside the book: the field, and the matches by chapter.
import { memo } from "react";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import { MAX_HITS, type Hit } from "./findInBook";
import type { Find, FindResults } from "./useFind";
import "./find.css";

export function FindSheet({
  find,
  format,
  pages,
  onSelect,
  onClose,
  leaving,
}: {
  find: Find;
  format: string;
  /** How many pages a PDF has; null for a book of flowing text. */
  pages: number | null;
  onSelect: (index: number) => void;
  onClose: () => void;
  leaving?: boolean;
}) {
  const { results } = find;
  const head = (
    <>
      <form
        className="find-field"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          find.submit();
          // Puts the phone's keyboard away, so the results show.
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <Icon name="search" size={20} />
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          aria-label="Search in this book"
          placeholder="Search in this book"
          value={find.query}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => find.type(e.target.value)}
        />
        {find.query && (
          <button
            type="button"
            className="reader-icon-btn"
            aria-label="Clear"
            onClick={(e) => {
              find.type("");
              e.currentTarget.form?.querySelector("input")?.focus();
            }}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </form>
      <div
        className="find-progress"
        style={{ scale: `${results.running ? results.progress : 0} 1` }}
        aria-hidden="true"
      />
    </>
  );
  return (
    <Sheet
      title="Search in this book"
      head={head}
      tall
      onClose={onClose}
      leaving={leaving}
    >
      {results.query && (
        <p className="find-status" role="status">
          {statusText(results, format, pages)}
        </p>
      )}
      <HitList
        hits={results.hits}
        active={find.active}
        paged={pages !== null}
        onSelect={onSelect}
      />
    </Sheet>
  );
}

/** What the search has to say about itself, in one or two sentences. */
export function statusText(
  { hits, running, more, empty, failed }: FindResults,
  format: string,
  pages: number | null,
): string {
  if (more) return `The first ${MAX_HITS} matches.`;
  if (running) return hits.length ? `${hits.length} found` : "Searching...";
  if (pages !== null && empty === pages)
    return format === "pdf"
      ? "This PDF is a scan: pictures of pages, with no text to search."
      : "This book is pictures of pages, with no text to search.";
  const parts = [hits.length ? `${hits.length} found` : "Nothing found."];
  if (pages !== null && empty)
    parts.push(
      `${empty} of ${pages} pages ${empty === 1 ? "has" : "have"} no text to search.`,
    );
  if (failed) parts.push("Part of the book could not be read.");
  return parts.length > 1 && hits.length
    ? `${parts[0]}. ${parts.slice(1).join(" ")}`
    : parts.join(" ");
}

interface Group {
  title: string;
  page: string | null;
  rows: [Hit, number][];
}

/** Under one heading: a chapter's matches, or a PDF page's. */
export function groupHits(hits: readonly Hit[], paged: boolean): Group[] {
  const groups: Group[] = [];
  let last: Hit | null = null;
  for (const [i, hit] of hits.entries()) {
    const same =
      last !== null &&
      (paged ? last.section === hit.section : last.chapter === hit.chapter);
    if (!same) {
      const page = paged ? `Page ${hit.section + 1}` : null;
      groups.push({
        title: hit.chapter ?? page ?? "",
        page: hit.chapter ? page : null,
        rows: [],
      });
    }
    groups[groups.length - 1].rows.push([hit, i]);
    last = hit;
  }
  return groups;
}

const HitList = memo(function HitList({
  hits,
  active,
  paged,
  onSelect,
}: {
  hits: readonly Hit[];
  active: number | null;
  paged: boolean;
  onSelect: (index: number) => void;
}) {
  return groupHits(hits, paged).map(({ title, page, rows }) => (
    <section key={rows[0][1]} className="find-group">
      {title && (
        <h3 className="mark-head">
          <span>{title}</span>
          <span>{page}</span>
        </h3>
      )}
      {rows.map(([hit, i]) => (
        <button
          key={i}
          className="find-hit"
          aria-current={i === active || undefined}
          ref={i === active ? showRow : undefined}
          onClick={() => onSelect(i)}
        >
          <span>
            {hit.before}
            <b>{hit.match}</b>
            {hit.after}
          </span>
        </button>
      ))}
    </section>
  ));
});

const showRow = (row: HTMLElement | null) =>
  row?.scrollIntoView({ block: "center" });
