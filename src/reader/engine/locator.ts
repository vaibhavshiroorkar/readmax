// Where the reader is in a book, in the form stored by Rust (books/models.rs).
import type { RelocateDetail } from "./foliate";

export type Locator =
  | { kind: "cfi"; cfi: string; fraction: number; snippet: string | null }
  | { kind: "page"; index: number; total: number; fraction: number };

const SNIPPET_LENGTH = 120;

/** Visible text at the position, whitespace collapsed, for re-anchoring later. */
export function snippetOf(text: string | undefined): string | null {
  const s = text?.replace(/\s+/g, " ").trim().slice(0, SNIPPET_LENGTH);
  return s ? s : null;
}

/** How far through the book, 0 to 1. foliate-js can report NaN while a
 *  MOBI book lays out its first page. */
export function fractionOf(detail: RelocateDetail): number {
  const f = detail.fraction;
  return f !== undefined && Number.isFinite(f) ? f : 0;
}

export function toLocator(
  detail: RelocateDetail,
  fixedLayout: boolean,
): Locator | null {
  const fraction = fractionOf(detail);
  if (fixedLayout) {
    const section = detail.section;
    if (!section) return null;
    return {
      kind: "page",
      index: section.current,
      total: section.total,
      fraction,
    };
  }
  if (!detail.cfi) return null;
  return {
    kind: "cfi",
    cfi: detail.cfi,
    fraction,
    snippet: snippetOf(detail.range?.toString()),
  };
}

/** What foliate's `init({ lastLocation })` accepts: a CFI or a section index. */
export function toInitTarget(locator: Locator): string | number {
  return locator.kind === "cfi" ? locator.cfi : locator.index;
}
