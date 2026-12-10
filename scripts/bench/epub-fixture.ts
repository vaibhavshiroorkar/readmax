// Builds a synthetic, deterministic EPUB 3 for page-turn benchmarks.
// Same options in, same bytes out, so results from different devices compare.
import { strToU8, zipSync, type Zippable } from "fflate";

export interface FixtureOptions {
  chapters: number;
  wordsPerChapter: number;
  seed: number;
}

export const DEFAULT_FIXTURE: FixtureOptions = {
  chapters: 30,
  wordsPerChapter: 4000,
  seed: 20261211,
};

// Fixed timestamp: zip entries carry an mtime, which would otherwise change the bytes.
const FIXED_DATE = new Date("2026-01-01T00:00:00Z");

const WORDS = (
  "the of and to in a is that for it as was with be by on not he I this are or his from at " +
  "which but have an they you were her she there one all we their been has when who will more " +
  "no if out so said what up its about into than them can only other new some could time these " +
  "two may then do first any my now such like our over man me even most made after also did many " +
  "before must through back years where much your way well down should because each just those " +
  "people how too little state good very make world still own see men work long get here between " +
  "both life being under never day same another know while last might us great old year off come " +
  "since against go came right used take three river garden window letter morning evening silence " +
  "lantern harbour orchard winter summer quietly suddenly gently remembered wondered whispered"
).split(" ");

/** Mulberry32: a tiny seeded PRNG. Quality is fine for filler text. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)];
}

function sentence(rand: () => number): string {
  const length = 8 + Math.floor(rand() * 13);
  const words = Array.from({ length }, () => pick(WORDS, rand));
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}

function chapterBody(words: number, rand: () => number): string {
  const paragraphs: string[] = [];
  let written = 0;
  while (written < words) {
    const sentences = 3 + Math.floor(rand() * 5);
    const text = Array.from({ length: sentences }, () => sentence(rand)).join(
      " ",
    );
    written += text.split(" ").length;
    paragraphs.push(`    <p>${text}</p>`);
  }
  return paragraphs.join("\n");
}

const pad = (n: number) => String(n).padStart(2, "0");
const chapterFile = (n: number) => `chapter-${pad(n)}.xhtml`;

function chapterXhtml(n: number, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en">
  <head>
    <title>Chapter ${n}</title>
    <link rel="stylesheet" type="text/css" href="style.css"/>
  </head>
  <body>
    <h1>Chapter ${n}</h1>
${body}
  </body>
</html>
`;
}

function navXhtml(chapters: number): string {
  const items = Array.from(
    { length: chapters },
    (_, i) =>
      `        <li><a href="${chapterFile(i + 1)}">Chapter ${i + 1}</a></li>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
  <head><title>Contents</title></head>
  <body>
    <nav epub:type="toc" id="toc">
      <h1>Contents</h1>
      <ol>
${items}
      </ol>
    </nav>
  </body>
</html>
`;
}

function packageOpf(chapters: number): string {
  const ids = Array.from({ length: chapters }, (_, i) => `ch${pad(i + 1)}`);
  const manifest = ids
    .map(
      (id, i) =>
        `    <item id="${id}" href="${chapterFile(i + 1)}" media-type="application/xhtml+xml"/>`,
    )
    .join("\n");
  const spine = ids.map((id) => `    <itemref idref="${id}"/>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:readmax:bench-fixture-v1</dc:identifier>
    <dc:title>ReadMax Benchmark</dc:title>
    <dc:creator>ReadMax</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
${manifest}
  </manifest>
  <spine>
${spine}
  </spine>
</package>
`;
}

const CONTAINER_XML = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

const STYLE_CSS = `body { line-height: 1.5; }
h1 { text-align: center; margin: 2em 0 1em; }
p { margin: 0; text-indent: 1.5em; text-align: justify; }
`;

export function buildBenchEpub(
  options: FixtureOptions = DEFAULT_FIXTURE,
): Uint8Array {
  const rand = seededRandom(options.seed);
  const files: Zippable = {
    // EPUB rule: "mimetype" must be the first entry and stored uncompressed.
    mimetype: [
      strToU8("application/epub+zip"),
      { level: 0, mtime: FIXED_DATE },
    ],
    "META-INF/container.xml": strToU8(CONTAINER_XML),
    "OEBPS/package.opf": strToU8(packageOpf(options.chapters)),
    "OEBPS/nav.xhtml": strToU8(navXhtml(options.chapters)),
    "OEBPS/style.css": strToU8(STYLE_CSS),
  };
  for (let n = 1; n <= options.chapters; n++) {
    const body = chapterBody(options.wordsPerChapter, rand);
    files[`OEBPS/${chapterFile(n)}`] = strToU8(chapterXhtml(n, body));
  }
  return zipSync(files, { level: 6, mtime: FIXED_DATE });
}
