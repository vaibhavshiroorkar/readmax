// Some books made from a PDF store every printed line as its own paragraph.
// At a larger text size each line wraps and leaves a stub and a gap in the
// middle of a sentence. This finds such chapters and shows the lines of one
// paragraph as one.
//
// Saved places and bookmarks count elements and letters (EPUB CFIs), and older
// versions read them too. So no element is added, moved or removed, and no text
// inside a paragraph changes: lines get an attribute, and a space goes between
// two paragraphs, where a CFI keeps a number free for it.

/** On a joined line: `start` or `end`, `below` when another block is right
 *  above it, and its kind (`k0`). */
export const LINE = "data-readmax-line";
/** On the block that holds joined lines: the kind of its first one. */
export const LINES = "data-readmax-lines";

/** Fewer lines that go on than this say too little about a chapter. */
const MIN_PAIRS = 20;
/** A line this much of the usual width, with the next word, is full. */
const FULL = 0.88;

/** Lists, tables and quotes break their lines on purpose. */
const HOLDERS = new Set(["body", "div", "section", "article", "main"]);
const KEEP_OUT = "li, dl, table, blockquote, figure, aside, nav, pre";
const NOT_TEXT = "br, img, svg, math, table, p, div, video, audio, hr";

const ENDS_SENTENCE = /[.!?:\u2026][\s"'\u201d\u2019)\]]*$/u;
const ENDS_CLAUSE = /[.,;:!?\u2026][\s"'\u201d\u2019)\]]*$/u;
const LOWER_START = /^["'\u201c\u2018([]*\p{Ll}/u;
const LIST_MARK =
  /^(?:\d{1,3}[.)]\s|[\u2022\u00b7\u25aa\u25e6*]|[-\u2013\u2014]\s*\p{Lu})/u;
/** Words with a capital only where a sentence or a line of verse starts. */
const VERSE_START =
  /^["'\u201c\u2018]*(?:And|But|Or|Nor|The|A|An|Of|To|For|From|In|On|At|By|With|That|Which|Who|Is|Was|As|If|When|Where|While)\b/;
/** The word goes on in the next line, or a dash that takes no space. */
const NO_SPACE_AFTER = /(?:\p{L}(?:-|--|\u2010|\u00ad)|\u2014)$/u;

interface Kind {
  name: string;
  sample: Element;
  /** Plain text at the left edge. */
  plain: boolean;
  look: string;
  indent: number;
}
interface Line {
  el: Element;
  text: string;
  kind: Kind;
}
/** What is between two lines: a line break, an empty paragraph or another
 *  element. */
type Item = Line | "br" | "empty" | "wall";

interface Joined {
  sheet: CSSStyleSheet;
  kinds: Map<string, Element>;
}
const joined = new WeakMap<Document, Joined>();

const styleOf = (el: Element) =>
  el.ownerDocument.defaultView!.getComputedStyle(el);
const px = (value: string) => Number.parseFloat(value) || 0;

/** Paragraphs with the same class in the same block look the same, so each
 *  look is measured once and not for each of thousands of lines. */
function kindFinder() {
  const kinds = new Map<string, Kind>();
  const parents = new Map<Element, number>();
  return (el: Element): Kind => {
    const parent = el.parentElement!;
    if (!parents.has(parent)) parents.set(parent, parents.size);
    const key = [
      parents.get(parent),
      el.className,
      el.getAttribute("style"),
      el.getAttribute("align"),
    ].join("|");
    let kind = kinds.get(key);
    if (!kind) {
      const s = styleOf(el);
      const sides = [
        s.marginLeft,
        s.marginRight,
        s.paddingLeft,
        s.paddingRight,
      ];
      kind = {
        name: `k${kinds.size}`,
        sample: el,
        plain:
          s.display === "block" &&
          ["", "none"].includes(s.float) &&
          ["", "start", "left", "justify"].includes(s.textAlign) &&
          sides.every((side) => Math.abs(px(side)) < 1),
        look: `${s.textAlign}|${s.fontSize}`,
        indent: px(s.textIndent),
      };
      kinds.set(key, kind);
    }
    return kind;
  };
}

/** The children of one block, in order. */
function itemsOf(parent: Element, kindOf: (el: Element) => Kind): Item[] {
  const items: Item[] = [];
  for (let n = parent.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === Node.TEXT_NODE) {
      if (n.nodeValue!.trim()) items.push("wall");
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as Element;
      const name = el.localName.toLowerCase();
      if (name === "br") items.push("br");
      else if (name !== "p" || el.querySelector(NOT_TEXT)) items.push("wall");
      else {
        const text = el.textContent!.replace(/\s+/g, " ").trim();
        if (!text) items.push("empty");
        else {
          const kind = kindOf(el);
          items.push(kind.plain ? { el, text, kind } : "wall");
        }
      }
    }
  }
  return items;
}

const isLine = (item: Item | undefined): item is Line =>
  item !== undefined && typeof item !== "string";

/** Lines with nothing between them. */
function pairsOf(items: Item[]): [Line, Line][] {
  const pairs: [Line, Line][] = [];
  items.forEach((item, i) => {
    const next = items[i + 1];
    if (isLine(item) && isLine(next)) pairs.push([item, next]);
  });
  return pairs;
}

const at = (sorted: number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];

const share = <T>(list: T[], test: (item: T) => boolean) =>
  list.filter(test).length / list.length;

/** The next word would not have fitted on the line. */
const isFull = ([line, next]: [Line, Line], width: number) =>
  line.text.length + 1 + next.text.split(" ", 1)[0].length >= FULL * width;

/** The usual line width in letters, or null when these are not the printed
 *  lines of running text. All signs must agree: verse has short lines too,
 *  but its lines stop at will and mostly at a comma or a full stop. */
function printedWidth(pairs: [Line, Line][], lines: Line[]): number | null {
  if (pairs.length < MIN_PAIRS) return null;
  const sort = (list: Line[]) =>
    list.map((line) => line.text.length).sort((a, b) => a - b);
  const lengths = sort(pairs.map(([line]) => line));
  const width = at(lengths, 0.9);
  const evenLines =
    width >= 25 &&
    width <= 120 &&
    at(lengths, 0.5) >= 0.75 * width &&
    at(sort(lines), 0.98) <= 1.35 * width;
  if (!evenLines) return null;
  const running =
    share(pairs, ([, next]) => LOWER_START.test(next.text)) >= 0.5 &&
    share(pairs, ([line]) => ENDS_CLAUSE.test(line.text)) <= 0.35 &&
    share(pairs, (pair) => isFull(pair, width)) >= 0.85;
  return running ? width : null;
}

/** A line in capitals only is a heading. */
const isHeading = ({ text }: Line) =>
  !/\p{Ll}/u.test(text) && (text.match(/\p{L}/gu)?.length ?? 0) > 3;

function goesOn(pair: [Line, Line], width: number, gaps: boolean): boolean {
  const [line, next] = pair;
  if (line.kind.look !== next.kind.look) return false;
  if (next.kind.indent > line.kind.indent + 1) return false;
  if (LIST_MARK.test(next.text) || isHeading(line) || isHeading(next))
    return false;
  const ended = ENDS_SENTENCE.test(line.text);
  // Without empty lines between paragraphs, this may be where one ends.
  if (ended && !LOWER_START.test(next.text)) return gaps && isFull(pair, width);
  if (isFull(pair, width)) return true;
  if (ended) return false;
  if (LOWER_START.test(next.text)) return line.text.length >= 0.5 * width;
  // A name may start the next line, but a comma or an "And" there is verse.
  return (
    line.text.length >= 0.7 * width &&
    !ENDS_CLAUSE.test(line.text) &&
    !VERSE_START.test(next.text)
  );
}

function mark(run: Line[], before: Item | undefined) {
  run.forEach(({ el, text, kind }, i) => {
    const words = [kind.name];
    if (i === 0) words.unshift(before === "br" ? "start" : "start below");
    if (i === run.length - 1) words.unshift("end");
    el.setAttribute(LINE, words.join(" "));
    if (i < run.length - 1) spaceAfter(el, !NO_SPACE_AFTER.test(text));
  });
}

/** Without a space the last word of a line runs into the first of the next,
 *  in a selection and a copy as well. */
function spaceAfter(el: Element, wanted: boolean) {
  const next = el.nextSibling;
  if (next?.nodeType === Node.TEXT_NODE) {
    if (!wanted) next.nodeValue = "";
    else if (!next.nodeValue) next.nodeValue = " ";
  } else if (wanted) el.after(" ");
}

/** A quick look that nearly every chapter fails, before any style is read:
 *  in ordinary text hardly a paragraph starts with a small letter. */
const startsLow = (paragraphs: Element[]) =>
  share(paragraphs, (p) => LOWER_START.test(p.textContent!.trimStart())) >= 0.2;

/** Joins the lines of a chapter that stores each as a paragraph. Returns how
 *  many lines now follow the one before them. */
export function joinLines(doc: Document): number {
  if (joined.has(doc) || !doc.body) return 0;
  const paragraphs = [...doc.getElementsByTagName("p")];
  if (paragraphs.length < MIN_PAIRS || !startsLow(paragraphs)) return 0;
  const parents = new Set<Element>();
  for (const p of paragraphs) parents.add(p.parentElement!);
  const kindOf = kindFinder();
  const blocks = [...parents]
    .filter(
      (el) => HOLDERS.has(el.localName.toLowerCase()) && !el.closest(KEEP_OUT),
    )
    .map((el) => itemsOf(el, kindOf));

  const pairs = blocks.flatMap(pairsOf);
  const lines = blocks.flat().filter(isLine);
  const width = printedWidth(pairs, lines);
  if (width === null) return 0;
  const gaps =
    blocks.flat().filter((item) => item === "br" || item === "empty").length >
    0.02 * lines.length;

  const kinds = new Map<string, Element>();
  let count = 0;
  for (const items of blocks) {
    let look: string | null = null;
    let run: Line[] = [];
    let before: Item | undefined = "wall";
    items.forEach((item, i) => {
      if (!isLine(item)) return;
      if (run.length === 0) before = items[i - 1] ?? "wall";
      run.push(item);
      const next = items[i + 1];
      // One block has one alignment for all the lines joined in it.
      if (
        isLine(next) &&
        (look === null || look === item.kind.look) &&
        goesOn([item, next], width, gaps)
      )
        return;
      if (run.length > 1) {
        if (look === null) {
          look = item.kind.look;
          item.el.parentElement!.setAttribute(LINES, run[0].kind.name);
        }
        mark(run, before);
        for (const { kind } of run) kinds.set(kind.name, kind.sample);
        count += run.length - 1;
      }
      run = [];
    });
  }
  if (count === 0) return 0;
  const Sheet = (doc.defaultView as Window & typeof globalThis).CSSStyleSheet;
  const sheet = new Sheet();
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  joined.set(doc, { sheet, kinds });
  styleJoined(doc);
  return count;
}

/** Joined lines sit in a block of their parent, which has the parent's
 *  alignment and no indent, so both are copied over from the paragraphs. Run
 *  again after the text options change. */
export function styleJoined(doc: Document) {
  const state = joined.get(doc);
  if (!state) return;
  // A paragraph's margins go on empty blocks, which end the line and collapse
  // with the margins next to them as those of the paragraph would.
  const rules = [
    `[${LINE}] { display: inline !important; margin-inline: 0 !important; }`,
    `[${LINE}~="end"]::after { content: "" !important; display: block !important; margin-bottom: inherit !important; }`,
  ];
  for (const [name, sample] of state.kinds) {
    const s = styleOf(sample);
    const start = `[${LINE}~="start"][${LINE}~="${name}"]`;
    if (px(s.textIndent) === 0)
      rules.push(
        `${start}::before { content: "" !important; display: block !important; margin-top: inherit !important; }`,
      );
    else {
      // An indent has to be on the text's own line, so a block cannot hold the
      // margin. A box as tall as the line and the margin makes the room.
      const box = (margin: number) =>
        `{ content: "" !important; display: inline-block !important; width: 0 !important; vertical-align: bottom !important; margin-inline-start: ${s.textIndent} !important; height: ${px(s.lineHeight) + margin}px !important; }`;
      const top = px(s.marginTop);
      rules.push(
        `${start}::before ${box(top)}`,
        `${start}[${LINE}~="below"]::before ${box(Math.max(0, top - px(s.marginBottom)))}`,
      );
    }
    rules.push(
      `[${LINES}="${name}"] { text-align: ${s.textAlign || "start"}; widows: 2; orphans: 2; }`,
    );
    // No line is lower than its block's own, usually about 1.2 to 1.35.
    const tight = px(s.lineHeight) / px(s.fontSize);
    if (tight < 1.4)
      rules.push(`[${LINES}="${name}"] { line-height: ${tight}; }`);
  }
  state.sheet.replaceSync(rules.join("\n"));
}
