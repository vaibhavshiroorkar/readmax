// Text as the search compares it: no capitals, accents or repeated spaces,
// with the way back to the original letters.

export interface Folded {
  text: string;
  /** Where each folded letter came from, and the raw length at the end. */
  at: readonly number[];
}

// Only the accents of Latin, Greek and Cyrillic. The marks of other scripts
// are letters: a Hindi word without its vowel signs is another word.
const DROPPED = /[\u0300-\u036f\u00ad\u200b-\u200d\u2060\ufeff]/g;

const foldedChars = new Map<string, string>();

function foldChar(char: string): string {
  let folded = foldedChars.get(char);
  if (folded === undefined) {
    folded = char
      .normalize("NFKD")
      .toLowerCase()
      .replace(DROPPED, "")
      // Books print curly quotes and long dashes; keyboards have neither.
      .replace(/[\u2018\u2019\u201a\u201b\u02bc]/g, "'")
      .replace(/[\u201c-\u201f]/g, '"')
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\s+/g, " ");
    foldedChars.set(char, folded);
  }
  return folded;
}

/** A plain loop: a whole chapter goes through it, up to 500,000 letters. */
export function fold(raw: string): Folded {
  let text = "";
  const at: number[] = [];
  let spaced = true;
  for (let i = 0; i < raw.length;) {
    const code = raw.charCodeAt(i);
    const char =
      code < 128 ? raw[i] : String.fromCodePoint(raw.codePointAt(i)!);
    const folded =
      code >= 97 && code <= 122 ? char : code <= 32 ? " " : foldChar(char);
    if (folded === " ") {
      if (!spaced) {
        text += " ";
        at.push(i);
      }
      spaced = true;
    } else if (folded) {
      text += folded;
      for (let k = 0; k < folded.length; k++) at.push(i);
      spaced = false;
    }
    i += char.length;
  }
  at.push(raw.length);
  return { text, at };
}

/** What to look for, or "" when there is nothing to search. */
export const foldQuery = (query: string) => fold(query).text.trim();

/** Start and end of each match in the raw text, in order. */
export function* matchesIn(
  { text, at }: Folded,
  needle: string,
): Generator<[start: number, end: number]> {
  if (!needle) return;
  let from = text.indexOf(needle);
  while (from !== -1) {
    const to = from + needle.length;
    // A match can end inside a ligature, one letter that folds to two.
    const end = at[to] > at[to - 1] ? at[to] : at[to - 1] + 1;
    yield [at[from], end];
    from = text.indexOf(needle, to);
  }
}
