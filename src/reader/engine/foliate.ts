// Typed surface over foliate-js's <foliate-view> element. Only what Readmax
// uses is declared here; add members as features need them.
import type { InitTarget } from "./locator";
import type { OpeningBook } from "./opening";
import "foliate-js/view.js";

export interface TocItem {
  label: string;
  href: string;
  subitems?: TocItem[] | null;
}

/** Progress through the book, as foliate-js reports it on every relocate. */
export interface RelocateDetail {
  /** 0 to 1 through the whole book. */
  fraction?: number;
  /** Position as an EPUB CFI. Stable across screen sizes and fonts. */
  cfi: string;
  /** Spine section index (0-based) and section count. */
  section?: { current: number; total: number };
  /** The table-of-contents entry the position falls under. */
  tocItem?: TocItem | null;
  /** The visible text. */
  range?: Range | null;
  /** Estimated minutes left in this section and in the book. */
  time?: { section: number; total: number };
}

/** Why the renderer moved. Only some reasons are the reader's own action. */
export type RelocateReason =
  "page" | "scroll" | "snap" | "navigation" | "selection" | "anchor";

export interface FoliateBook extends OpeningBook {
  sections: (OpeningBook["sections"][number] & {
    createDocument?(): Promise<Document>;
    /** A PDF page's text, piece by piece (scripts/lib/foliatePatches.ts). */
    getText?(): Promise<{ str?: string; hasEOL?: boolean }[]>;
  })[];
  resolveHref?(href: string): {
    index: number;
    anchor(doc: Document): Element | null;
  } | null;
  metadata?: { title?: unknown; author?: unknown };
  toc?: TocItem[];
  dir?: string;
}

export interface FoliateRenderer extends HTMLElement {
  setStyles?(css: string): void;
  /** The documents on screen: one chapter, or the frames of a spread, left
   *  one first and an empty one included. */
  getContents(): { doc: Document }[];
  /** Fixed pages only: where a page sits among the spreads. */
  getSpreadOf?(
    section: unknown,
  ): { index: number; side: "left" | "right" | "center" } | undefined;
}

export interface FoliateView extends HTMLElement {
  open(book: Blob | File | string): Promise<void>;
  init(options: {
    lastLocation?: InitTarget;
    showTextStart?: boolean;
  }): Promise<void>;
  next(distance?: number): Promise<void>;
  prev(distance?: number): Promise<void>;
  goLeft(): Promise<void>;
  goRight(): Promise<void>;
  goTo(target: InitTarget): Promise<unknown>;
  goToFraction(fraction: number): Promise<void>;
  /** The place of a range in a section's document. */
  getCFI(index: number, range: Range): string;
  /** The contents entry a range falls under. */
  getProgressOf(index: number, range: Range): { tocItem?: TocItem | null };
  close(): void;
  readonly book: FoliateBook;
  readonly isFixedLayout: boolean;
  readonly lastLocation: RelocateDetail | null;
  readonly renderer: FoliateRenderer;
}

export type RelocateEvent = CustomEvent<RelocateDetail>;
export type LoadEvent = CustomEvent<{ doc: Document; index: number }>;

export function createFoliateView(): FoliateView {
  return document.createElement("foliate-view") as FoliateView;
}

/** Resolves with the next relocate event, or rejects after `timeoutMs`. */
export function nextRelocate(
  view: FoliateView,
  timeoutMs: number,
): Promise<RelocateDetail> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      view.removeEventListener("relocate", onRelocate);
      reject(new Error(`No relocate event within ${timeoutMs} ms`));
    }, timeoutMs);
    function onRelocate(event: Event) {
      clearTimeout(timer);
      resolve((event as RelocateEvent).detail);
    }
    view.addEventListener("relocate", onRelocate, { once: true });
  });
}
