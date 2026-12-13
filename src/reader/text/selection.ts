// What a text selection in a book offers to define. The Rust side cleans the
// word further (possessives, base forms); this only decides whether the
// Define bar shows. Up to 4 words, since WordNet has phrases like "ice cream".
const MAX_WORDS = 4;
const MAX_CHARS = 60;

export function wordToDefine(text: string): string | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > MAX_WORDS) return null;
  const word = words.join(" ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (!word || word.length > MAX_CHARS || !/\p{L}/u.test(word)) return null;
  return word;
}

/** What a selection offers to search the web for: any text with a letter or
 *  a digit, on one line. Rust shortens it and builds the link. */
export function textToSearch(text: string): string | null {
  const line = text.trim().split(/\s+/).join(" ");
  return /[\p{L}\p{N}]/u.test(line) ? line : null;
}
