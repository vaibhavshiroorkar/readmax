// Books opened with Readmax from outside it: File Explorer's Open with, or
// Android's open and share sheets (src-tauri/src/books/incoming.rs). Rust
// takes the sources itself; the page only asks what came in.
import { invoke } from "@tauri-apps/api/core";
import type { BookEntry } from "./books";

export interface Opened {
  book: BookEntry;
  /** A copy sits in a library folder, so there is nothing to add. */
  inLibrary: boolean;
}

export interface IncomingBooks {
  opened: Opened[];
  failed: string[];
}

export type Kept = "copied" | "alreadyThere" | "noMainFolder";

/** Opens what came in since the last call. Empty when nothing did. */
export function openIncoming(): Promise<IncomingBooks> {
  return invoke("open_incoming");
}

/** Add to library: copies the book into the main folder. */
export function keepIncoming(hash: string): Promise<Kept> {
  return invoke("keep_incoming", { hash });
}

export interface IncomingPlan {
  /** The book to open in the reader. */
  open: BookEntry | null;
  /** Offer Add to library: the book is in no library folder. */
  offerAdd: boolean;
  notice: string | null;
  error: string | null;
}

/** What the app does with the books that came in: it opens the first. */
export function planIncoming({ opened, failed }: IncomingBooks): IncomingPlan {
  const first = opened.length ? opened[0] : null;
  const error = failed.length
    ? `Could not open ${failed.length === 1 ? failed[0] : `${failed.length} files`}.`
    : null;
  return {
    open: first?.book ?? null,
    offerAdd: first !== null && !first.inLibrary,
    notice:
      opened.length > 1
        ? `Opened ${opened.length} books. The others are in All books.`
        : null,
    error,
  };
}

export function keptText(kept: Kept): string {
  switch (kept) {
    case "copied":
      return "Added to your library.";
    case "alreadyThere":
      return "It is already in your library.";
    case "noMainFolder":
      return "Add a library folder first. The book is copied there.";
  }
}
