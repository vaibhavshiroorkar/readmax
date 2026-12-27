// foliate-js ships plain JavaScript with no type declarations.
// Readmax imports view.js only for its side effect (registering <foliate-view>);
// the typed surface it uses lives in ./foliate.ts.
declare module "foliate-js/view.js" {
  export function makeBook(file: File): Promise<{
    getCover?(): Blob | null | Promise<Blob | null>;
    destroy?(): void | Promise<void>;
  }>;
}

// The OPDS parser: Atom feeds in, objects shaped like OPDS 2 JSON out.
// src/catalog/feed.ts reads them through its own loose types.
declare module "foliate-js/opds.js" {
  export const SYMBOL: { CONTENT: symbol; SUMMARY: symbol };
  export function getFeed(doc: Document): unknown;
  export function getOpenSearch(doc: Document): {
    search: (map: Map<string | null, Map<string, string>>) => string;
  };
}

// Places in a book as EPUB CFIs.
declare module "foliate-js/epubcfi.js" {
  export const isCFI: RegExp;
  /** The start of a range CFI, or its end. */
  export function collapse(cfi: string, toEnd?: boolean): string;
  export function compare(a: string, b: string): number;
  export function fromRange(range: Range): string;
  export function parse(cfi: string): unknown;
  export function toRange(doc: Document, parts: unknown): Range;
}
