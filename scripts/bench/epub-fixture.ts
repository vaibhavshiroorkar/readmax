// Builds a synthetic, deterministic EPUB 3 for page-turn benchmarks.
// Same options in, same bytes out, so results from different devices compare.
import { buildEpub } from "../lib/epub.ts";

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

const STYLE_CSS = `body { line-height: 1.5; }
h1 { text-align: center; margin: 2em 0 1em; }
p { margin: 0; text-indent: 1.5em; text-align: justify; }
`;

export function buildBenchEpub(
  options: FixtureOptions = DEFAULT_FIXTURE,
): Uint8Array {
  const rand = seededRandom(options.seed);
  const chapters = Array.from({ length: options.chapters }, (_, i) => ({
    title: `Chapter ${i + 1}`,
    body: chapterBody(options.wordsPerChapter, rand),
  }));
  return buildEpub({
    identifier: "urn:readmax:bench-fixture-v1",
    title: "ReadMax Benchmark",
    author: "ReadMax",
    chapters,
    css: STYLE_CSS,
  });
}
