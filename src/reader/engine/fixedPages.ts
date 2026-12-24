// What foliate's fixed-layout view (PDF, comics) shows: it can put two pages
// side by side but reports only one of them.
import type { FoliateView } from "./foliate";

/** The section numbers of the pages on screen, `current` included. */
export function pagesInView(view: FoliateView, current: number): number[] {
  const { renderer, book } = view;
  const spread = renderer.getSpreadOf?.(book.sections[current]);
  const shown = renderer.getContents().filter(({ doc }) => {
    const frame = doc?.defaultView?.frameElement as HTMLElement | null;
    // In portrait foliate keeps the other page of the spread, hidden.
    return (
      !!frame &&
      frame.style.display !== "none" &&
      frame.parentElement?.style.display !== "none"
    );
  });
  if (!spread || shown.length < 2) return [current];
  return [current - 1, current, current + 1].filter(
    (i) => renderer.getSpreadOf?.(book.sections[i])?.index === spread.index,
  );
}

/** The document of one page on screen. */
export function pageDocument(
  { renderer, book }: FoliateView,
  index: number,
): Document | null {
  const side = renderer.getSpreadOf?.(book.sections[index])?.side;
  return renderer.getContents()[side === "right" ? 1 : 0]?.doc ?? null;
}

/** The text of a PDF page, from the layer PDF.js lays over its picture;
 *  empty for a scan or a comic. */
export function layerText(doc: Document | null): string {
  const layer = doc?.querySelector(".textLayer");
  if (!layer) return "";
  // A line ends with a <br>, which textContent leaves out.
  return [...layer.childNodes]
    .map((n) => (n.nodeName === "BR" ? " " : (n.textContent ?? "")))
    .join("");
}
