// The place a bookmark keeps, and the words its row in the list shows.
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { snippetOf, toLocator, type Locator } from "../engine/locator";
import { chapterText } from "../text/chapterText";

/** Letters from the top edge of the page to a bookmark. */
const INSIDE = 8;
/** Fewer letters than this are the end of the paragraph above. */
const WORDS = 3;

/**
 * The visible range without what is left of the paragraph above, and a spot a
 * few letters into its first line. The spot is what a bookmark keeps: the very
 * start of the range moves by a letter from one visit to the next, and a
 * bookmark on that edge would often seem to be on the page before.
 */
export function firstWords(range: Range): { words: Range; spot: Range } {
  const words = range.cloneRange();
  const walker = range.startContainer.ownerDocument!.createTreeWalker(
    range.commonAncestorContainer,
    NodeFilter.SHOW_TEXT,
  );
  walker.currentNode = range.startContainer;
  let node: Node | null = range.startContainer;
  let offset = range.startOffset;
  const letters = () =>
    node?.nodeType === Node.TEXT_NODE ? node.nodeValue!.length - offset : 0;
  while (node && letters() < WORDS) {
    node = walker.nextNode();
    offset = 0;
    // A line break between two paragraphs is not a word.
    if (node && !node.nodeValue?.trim()) offset = node.nodeValue!.length;
  }
  if (!node || range.comparePoint(node, offset) !== 0)
    return { words: range, spot: range };
  words.setStart(node, offset);
  const spot = words.cloneRange();
  const inside = offset + Math.min(INSIDE, Math.floor(letters() / 2));
  if (range.comparePoint(node, inside) === 0) spot.setStart(node, inside);
  return { words, spot };
}

export function bookmarkPlace(
  view: FoliateView,
  location: RelocateDetail,
): Locator | null {
  const { range, section } = location;
  const place = toLocator(location, view.isFixedLayout);
  if (place?.kind !== "cfi" || !range || !section) return place;
  const { words, spot } = firstWords(range);
  return {
    ...place,
    cfi: view.getCFI(section.current, spot),
    // Range.toString() runs a title into the text below it.
    snippet: snippetOf(chapterText(words.cloneContents()).raw),
  };
}
