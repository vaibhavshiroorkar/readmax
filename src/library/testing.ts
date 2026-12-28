// Test data for the library's pure functions. Imported by tests only.
import type { BookEntry } from "./books";
import type { Shelf } from "./library";
import { displayTitle } from "./query";

let n = 0;

/** A book with defaults; each gets its own hash. */
export function book(over: Partial<BookEntry>): BookEntry {
  n += 1;
  return {
    hash: n.toString(16).padStart(32, "0"),
    path: "C:/b/x.epub",
    fileName: "x.epub",
    title: null,
    customTitle: null,
    author: null,
    format: "epub",
    series: null,
    seriesIndex: null,
    seriesSource: null,
    pageCount: null,
    coverVersion: 0,
    customCoverVersion: null,
    addedAt: 0,
    lastOpened: 0,
    copies: 1,
    progress: null,
    readMark: null,
    favourite: false,
    shelves: [],
    tags: [],
    ...over,
  };
}

export const shelf = (
  id: number,
  name: string,
  position: number | null = null,
): Shelf => ({
  id,
  name,
  createdAt: 0,
  position,
});

export const titles = (bs: BookEntry[]) => bs.map(displayTitle);
