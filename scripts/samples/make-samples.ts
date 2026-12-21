// Writes generated test books to samples/generated/ (git-ignored):
//   sample.epub    30-chapter novel (the benchmark book)
//   scripted.epub  carries scripts that must NOT run (Content Security Policy check)
//   footnotes.epub one link for each kind of note the reader previews
//   sample.pdf     24 text pages with an outline
//   sample.cbz     20 numbered comic pages
//   library/       a messy folder to point the library at: junk, receipts, a
//                  short PDF, a duplicate, series by metadata, name and folder
// Usage: npm run samples
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { buildBenchEpub } from "../bench/epub-fixture.ts";
import { buildEpub, chapterFile, FIXED_DATE } from "../lib/epub.ts";
import { buildPdf } from "../lib/pdf.ts";
import { comicPage } from "../lib/png.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const outDir = join(root, "samples", "generated");

/** Anything that runs sets window.top.__readmaxScriptRan, which a check reads. */
export function buildScriptedEpub(): Uint8Array {
  const mark = (how: string) => `window.top.__readmaxScriptRan = "${how}";`;
  return buildEpub({
    identifier: "urn:readmax:scripted-test-v1",
    title: "Scripted EPUB (scripts must not run)",
    author: "Readmax",
    scripted: true,
    chapters: [
      {
        title: "Scripts in this book",
        head: `    <script>${mark("inline")}</script>\n    <script src="evil.js"></script>`,
        body: [
          "    <p>This book tries to run scripts four ways. If Readmax is safe, none of them run.</p>",
          `    <p><img src="missing.png" alt="" onerror='${mark("onerror")}'/></p>`,
          `    <p><a href='javascript:${mark("link")}'>A javascript: link</a></p>`,
        ].join("\n"),
      },
    ],
    resources: [
      {
        href: "evil.js",
        mediaType: "application/javascript",
        data: mark("external"),
      },
    ],
  });
}

/** Each paragraph links one way a book marks a note: EPUB 3 types, then
 *  EPUB 2 habits the reader recognises by the note's place. */
export function buildFootnotesEpub(): Uint8Array {
  const ops = 'xmlns:epub="http://www.idpf.org/2007/ops"';
  const notes = chapterFile(2);
  const back = (n: number) => `<a href="${chapterFile(1)}#r${n}">${n}</a>`;
  const filler = Array.from(
    { length: 12 },
    () => "    <p>Filler text, so the notes sit pages away from the links.</p>",
  ).join("\n");
  return buildEpub({
    identifier: "urn:readmax:footnotes-test-v1",
    title: "Footnotes Test",
    author: "Readmax",
    chapters: [
      {
        title: "Text with notes",
        body: [
          `    <p>An EPUB 3 footnote.<a ${ops} epub:type="noteref" id="r1" href="#n1">1</a></p>`,
          `    <aside ${ops} epub:type="footnote" id="n1"><p>${back(1)} The footnote, kept in the chapter.</p></aside>`,
          `    <p>An endnote.<a ${ops} epub:type="noteref" id="r2" href="${notes}#n2">2</a></p>`,
          `    <p>A rearnote.<a ${ops} epub:type="noteref" id="r3" href="${notes}#n3">3</a></p>`,
          `    <p>An unmarked superscript.<sup><a id="r4" href="${notes}#n4">4</a></sup></p>`,
          `    <p>An unmarked link to an aside.<a id="r5" href="${notes}#n5">[5]</a></p>`,
          `    <p>An unmarked link into a notes list.<a id="r6" href="${notes}#n6">6</a></p>`,
          `    <p>An unmarked link to a short note with a way back.<a id="r7" href="${notes}#n7">7</a></p>`,
          `    <p>A superscript link to an empty anchor.<sup><a id="r8" href="${notes}#n8">8</a></sup></p>`,
          `    <p>A short link that is not a note: <a href="${notes}#plain">here</a>.</p>`,
        ].join("\n"),
      },
      {
        title: "Notes",
        body: [
          filler,
          `    <section ${ops} epub:type="endnotes"><ol>`,
          `      <li ${ops} epub:type="endnote" id="n2"><p>${back(2)} The endnote, in the notes chapter.</p></li>`,
          `      <li ${ops} epub:type="rearnote" id="n3"><p>${back(3)} The rearnote.</p></li>`,
          "    </ol></section>",
          `    <p id="n4">${back(4)} The superscript's note.</p>`,
          `    <aside id="n5"><p>${back(5)} A note in an aside.</p></aside>`,
          `    <div class="footnotes"><ol><li id="n6"><p>${back(6)} A note in a notes list.</p></li></ol></div>`,
          `    <p id="n7">${back(7)} A short note with a way back.</p>`,
          '    <a id="n8"></a>',
          "    <p>The note after an empty anchor.</p>",
          '    <p id="plain">An ordinary paragraph the short link jumps to.</p>',
          filler,
        ].join("\n"),
      },
    ],
  });
}

function buildSamplePdf(): Uint8Array {
  const pages = Array.from({ length: 24 }, (_, i) => ({
    heading: `Part ${i + 1}`,
    lines: Array.from(
      { length: 30 },
      (_, l) =>
        `Line ${l + 1} of part ${i + 1}. The quick brown fox jumps over the lazy dog.`,
    ),
  }));
  return buildPdf("Readmax Sample PDF", pages);
}

function buildSampleCbz(): Uint8Array {
  const files: Record<string, [Uint8Array, { mtime: Date; level: 0 }]> = {};
  for (let n = 1; n <= 20; n++)
    files[`page-${String(n).padStart(3, "0")}.png`] = [
      comicPage(n),
      { mtime: FIXED_DATE, level: 0 },
    ];
  return zipSync(files);
}

function smallEpub(title: string, series?: { name: string; index: number }) {
  return buildEpub({
    identifier: `urn:readmax:sample:${title}`,
    title,
    author: "Sample Author",
    series,
    chapters: [1, 2, 3].map((n) => ({
      title: `Chapter ${n}`,
      body: `    <p>${title}, chapter ${n}.</p>`,
    })),
  });
}

/** A novel with a cover image and a picture in its first chapter, like most
 *  real EPUBs and unlike the plain samples above. */
function illustratedEpub(): Uint8Array {
  return buildEpub({
    identifier: "urn:readmax:sample:illustrated",
    title: "The Painted Map",
    author: "Sample Illustrator",
    resources: [
      {
        href: "images/cover.png",
        mediaType: "image/png",
        data: comicPage(42),
        properties: "cover-image",
      },
      {
        href: "images/map.png",
        mediaType: "image/png",
        data: comicPage(8, 600, 400),
      },
    ],
    chapters: [
      {
        title: "Chapter 1",
        body: `    <p>The map, as the captain drew it:</p>
    <p><img src="images/map.png" alt="A map showing the number 8"/></p>`,
      },
      { title: "Chapter 2", body: "    <p>The second chapter.</p>" },
    ],
  });
}

function textPdf(title: string, pages: number, linesPerPage: number) {
  return buildPdf(
    title,
    Array.from({ length: pages }, (_, i) => ({
      heading: `${title}, page ${i + 1}`,
      lines: Array.from(
        { length: linesPerPage },
        (_, l) => `Line ${l + 1}. Filler text to give the file some weight.`,
      ),
    })),
  );
}

function comic(first: number, pages: number): Uint8Array {
  const files: Record<string, [Uint8Array, { mtime: Date; level: 0 }]> = {};
  for (let n = first; n < first + pages; n++)
    files[`${String(n).padStart(3, "0")}.png`] = [
      comicPage(n),
      { mtime: FIXED_DATE, level: 0 },
    ];
  return zipSync(files);
}

/** Files under library/, by relative path. */
export function buildSampleLibrary(): [string, Uint8Array | string][] {
  const road = smallEpub("The Long Road", { name: "Road Trilogy", index: 1 });
  return [
    ["Novels/The Long Road.epub", road],
    [
      "Novels/The Long Return.epub",
      smallEpub("The Long Return", { name: "Road Trilogy", index: 2 }),
    ],
    ["Novels/Standalone.epub", smallEpub("Standalone")],
    ["Novels/The Painted Map.epub", illustratedEpub()],
    ["Novels/Backup/The Long Road (copy).epub", road],
    ["Wheel/01 First Turning.epub", smallEpub("First Turning")],
    ["Wheel/02 Second Turning.epub", smallEpub("Second Turning")],
    ["Comics/Saga 01.cbz", comic(1, 6)],
    ["Comics/Saga 02.cbz", comic(7, 6)],
    ["Comics/Saga 03.cbz", comic(13, 6)],
    ["Comics/.readmaxignore", "drafts/\n"],
    ["Comics/drafts/Saga 00.cbz", comic(30, 2)],
    ["Papers/Sample Paper.pdf", buildSamplePdf()],
    ["Papers/Two page memo.pdf", textPdf("Two page memo", 2, 700)],
    ["Download/Amazon invoice.pdf", textPdf("Invoice", 9, 300)],
    ["Download/boarding-pass.pdf", textPdf("Boarding pass", 1, 5)],
    ["WhatsApp/Documents/forwarded.pdf", textPdf("Forwarded", 30, 300)],
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const libDir = join(outDir, "library");
  rmSync(libDir, { recursive: true, force: true });
  for (const [rel, data] of buildSampleLibrary()) {
    const path = join(libDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  }
  console.log(`library/: ${buildSampleLibrary().length} files`);
  mkdirSync(outDir, { recursive: true });
  const outputs: [string, Uint8Array][] = [
    ["sample.epub", buildBenchEpub()],
    ["scripted.epub", buildScriptedEpub()],
    ["footnotes.epub", buildFootnotesEpub()],
    ["sample.pdf", buildSamplePdf()],
    ["sample.cbz", buildSampleCbz()],
  ];
  for (const [name, bytes] of outputs) {
    writeFileSync(join(outDir, name), bytes);
    console.log(`${name}: ${(bytes.length / 1024).toFixed(0)} KiB`);
  }
}
