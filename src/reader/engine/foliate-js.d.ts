// foliate-js ships plain JavaScript with no type declarations.
// Readmax imports view.js only for its side effect (registering <foliate-view>);
// the typed surface it uses lives in ./foliate.ts.
declare module "foliate-js/view.js";
declare module "foliate-js/pdf.js";

// The OPDS parser: Atom feeds in, objects shaped like OPDS 2 JSON out.
// src/catalog/feed.ts reads them through its own loose types.
declare module "foliate-js/opds.js" {
  export const SYMBOL: { CONTENT: symbol; SUMMARY: symbol };
  export function getFeed(doc: Document): unknown;
  export function getOpenSearch(doc: Document): {
    search: (map: Map<string | null, Map<string, string>>) => string;
  };
}
