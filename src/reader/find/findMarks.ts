// Marks the matches on the pages on screen. The browser draws them (CSS
// highlights), so the book's own document stays as it is and its places
// stay right. A WebView from before 2022 has none: results and jumps work
// there without marks.
import { pageDocument, pagesInView } from "../engine/fixedPages";
import type { FoliateView } from "../engine/foliate";
import { chapterText, textRoot } from "../text/chapterText";
import type { Hit } from "./findInBook";
import { fold, foldQuery, matchesIn } from "./fold";

const ALL = "readmax-find";
const CURRENT = "readmax-find-current";
/** A word like "the" in a very long chapter. */
const MAX_MARKS = 2000;

const CSS_RULES = `
::highlight(${ALL}) { background-color: rgb(255 196 0 / 0.4); }
::highlight(${CURRENT}) { background-color: rgb(255 128 0 / 0.65); }`;

type FrameWindow = Window & typeof globalThis;
const styled = new WeakSet<Document>();

/** The ranges of every match in a document, in the order of `Hit.nth`. */
export function matchRanges(doc: Document, query: string): Range[] {
  const text = chapterText(textRoot(doc));
  const ranges: Range[] = [];
  for (const [start, end] of matchesIn(fold(text.raw), foldQuery(query))) {
    ranges.push(text.range(start, end));
    if (ranges.length === MAX_MARKS) break;
  }
  return ranges;
}

export function markDocument(
  doc: Document,
  section: number,
  query: string,
  current: Hit,
) {
  const win = doc.defaultView as FrameWindow | null;
  if (!win?.CSS?.highlights) return;
  if (!styled.has(doc)) {
    const sheet = new win.CSSStyleSheet();
    sheet.replaceSync(CSS_RULES);
    doc.adoptedStyleSheets.push(sheet);
    styled.add(doc);
  }
  const ranges = matchRanges(doc, query);
  const now = section === current.section ? ranges[current.nth] : undefined;
  const { highlights } = win.CSS;
  highlights.set(ALL, new win.Highlight(...ranges.filter((r) => r !== now)));
  highlights.set(CURRENT, new win.Highlight(...(now ? [now] : [])));
}

/** The documents on screen with the section each one shows. */
export function shownDocuments(view: FoliateView): [Document, number][] {
  const current = view.lastLocation?.section?.current;
  if (current === undefined) return [];
  const pages = view.isFixedLayout ? pagesInView(view, current) : [current];
  return pages.flatMap((page): [Document, number][] => {
    const doc = view.isFixedLayout
      ? pageDocument(view, page)
      : view.renderer.getContents()[0]?.doc;
    return doc ? [[doc, page]] : [];
  });
}

export function clearMarks(view: FoliateView) {
  for (const { doc } of view.renderer.getContents()) {
    const highlights = (doc?.defaultView as FrameWindow | null)?.CSS
      ?.highlights;
    highlights?.delete(ALL);
    highlights?.delete(CURRENT);
  }
}
