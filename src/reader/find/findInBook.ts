// Finds words in the open book, chapter by chapter, without holding up the
// page. foliate has a search of its own; the design note says why it is not
// used (docs/superpowers/specs/2026-12-23-bookmarks-and-search-design.md).
import { logFailure } from "../../util/log";
import type { FoliateView } from "../engine/foliate";
import { chapterText, pdfPageDocument, textRoot } from "../text/chapterText";
import { fold, foldQuery, matchesIn } from "./fold";

export interface Hit {
  /** The chapter file or page it is in, and which match it is there. */
  section: number;
  nth: number;
  /** For FoliateView.goTo: a CFI, or a page's index. */
  place: string | number;
  chapter: string | null;
  before: string;
  match: string;
  after: string;
}

export interface FindBatch {
  /** Found since the last batch, in book order. */
  hits: Hit[];
  /** How much of the book has been searched, 0 to 1. */
  progress: number;
  /** Chapters or pages without any text, so far. */
  empty: number;
  /** Chapters or pages that could not be read, so far. */
  failed: number;
  /** There are more matches than MAX_HITS; the search stopped there. */
  more: boolean;
}

export const MAX_HITS = 500;
/** Work this long, then let the page answer a tap. */
const SLICE_MS = 16;
/** Results reach the list this often. */
const BATCH_MS = 120;

const BEFORE = 40;
const AFTER = 90;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

export async function* findInBook(
  view: FoliateView,
  query: string,
  signal: AbortSignal,
): AsyncGenerator<FindBatch> {
  const needle = foldQuery(query);
  const { sections } = view.book;
  let count = 0;
  let empty = 0;
  let failed = 0;
  let hits: Hit[] = [];
  let sliceStart = performance.now();
  let batchStart = sliceStart;

  for (const [index, section] of sections.entries()) {
    try {
      const doc = await (section.getText
        ? section.getText().then(pdfPageDocument)
        : section.createDocument?.());
      if (signal.aborted) return;
      const text = doc && chapterText(textRoot(doc));
      if (!text?.raw.trim()) empty += 1;
      else {
        let nth = 0;
        for (const [start, end] of matchesIn(fold(text.raw), needle)) {
          if (count === MAX_HITS) {
            const progress = (index + 1) / sections.length;
            yield { hits, progress, empty, failed, more: true };
            return;
          }
          const range = text.range(start, end);
          hits.push({
            section: index,
            nth,
            place: view.isFixedLayout ? index : view.getCFI(index, range),
            chapter:
              view.getProgressOf(index, range).tocItem?.label?.trim() || null,
            ...excerpt(text.raw, start, end),
          });
          nth += 1;
          count += 1;
        }
      }
    } catch (e) {
      // One damaged chapter must not hide what the others hold.
      logFailure("FIND_CHAPTER_FAILED", e);
      failed += 1;
    }
    const now = performance.now();
    const last = index === sections.length - 1;
    if (last || now - batchStart > BATCH_MS) {
      const progress = (index + 1) / sections.length;
      yield { hits, progress, empty, failed, more: false };
      hits = [];
      batchStart = now;
    }
    if (!last && now - sliceStart > SLICE_MS) {
      await pause();
      sliceStart = performance.now();
    }
    if (signal.aborted) return;
  }
}

const oneLine = (s: string) => s.replace(/\u00ad/g, "").replace(/\s+/g, " ");

/** The match with the words around it, cut between words. */
export function excerpt(
  raw: string,
  start: number,
  end: number,
): Pick<Hit, "before" | "match" | "after"> {
  let before = oneLine(raw.slice(Math.max(0, start - BEFORE), start));
  if (start > BEFORE) before = `...${before.replace(/^\S*\s(?=\S)/, "")}`;
  let after = oneLine(raw.slice(end, end + AFTER));
  if (end + AFTER < raw.length)
    after = `${after.replace(/(\S)\s\S*$/, "$1")}...`;
  return {
    before: before.trimStart(),
    match: oneLine(raw.slice(start, end)),
    after: after.trimEnd(),
  };
}
