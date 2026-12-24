// The text of a chapter or a PDF page as one string, and ranges from
// positions in it.

export interface ChapterText {
  raw: string;
  range(start: number, end: number): Range;
}

const SKIPPED = new Set(["script", "style", "head", "title", "template"]);

/** Words on two sides of one of these do not touch on the page. */
const BLOCKS = new Set(
  (
    "address article aside blockquote body br caption dd details div dl dt " +
    "figcaption figure footer h1 h2 h3 h4 h5 h6 header hr img li main nav ol " +
    "p pre section summary table tbody td tfoot th thead tr ul"
  ).split(" "),
);

/** The part of a document that holds the book's words. */
export const textRoot = (doc: Document): Element =>
  doc.querySelector(".textLayer") ?? doc.body ?? doc.documentElement;

export function chapterText(root: Element | DocumentFragment): ChapterText {
  const parts: string[] = [];
  const nodes: Text[] = [];
  const starts: number[] = [];
  let length = 0;
  const add = (s: string) => {
    parts.push(s);
    length += s.length;
  };
  const walk = (parent: Node) => {
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (
        n.nodeType === Node.TEXT_NODE ||
        n.nodeType === Node.CDATA_SECTION_NODE
      ) {
        nodes.push(n as Text);
        starts.push(length);
        add((n as Text).data);
      } else if (n.nodeType === Node.ELEMENT_NODE) {
        const name = (n as Element).localName.toLowerCase();
        if (SKIPPED.has(name)) continue;
        const block = BLOCKS.has(name);
        if (block) add(" ");
        walk(n);
        if (block) add(" ");
      }
    }
  };
  walk(root);

  /** The last node that starts at or before `pos`. */
  const nodeAt = (pos: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= pos) low = mid;
      else high = mid - 1;
    }
    return low;
  };
  return {
    raw: parts.join(""),
    range(start, end) {
      const range = root.ownerDocument.createRange();
      const first = nodeAt(start);
      // From the last letter, so the range never runs into the next node.
      const last = nodeAt(end - 1);
      range.setStart(nodes[first], start - starts[first]);
      range.setEnd(
        nodes[last],
        Math.min(end - starts[last], nodes[last].data.length),
      );
      return range;
    },
  };
}

/** A PDF page's text as a document, laid out like the text layer PDF.js puts
 *  on the page: the search and the marks then read the same words. */
export function pdfPageDocument(
  items: readonly { str?: string; hasEOL?: boolean }[],
): Document {
  const doc = document.implementation.createHTMLDocument("");
  for (const { str, hasEOL } of items) {
    if (str) doc.body.append(str);
    if (hasEOL) doc.body.append(doc.createElement("br"));
  }
  return doc;
}
