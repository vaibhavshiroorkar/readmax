// What the Internet tab says about a download.
import { FORMAT_NAMES } from "../library/formats";
import { displayTitle } from "../library/query";
import type { DownloadNote } from "./api";

export function downloadText(note: DownloadNote): string {
  switch (note.state) {
    case "saving":
      if (note.name) return `Saving ${note.name}...`;
      return note.percent === undefined
        ? "Saving a book..."
        : `Saving a book: ${note.percent}%`;
    case "saved":
      return `Saved ${note.name} to your library.`;
    case "already":
      return `${displayTitle(note.book)} is already in your library.`;
    case "refused":
      return `${note.name || "That file"} is not a book. Readmax saves ${FORMAT_NAMES} files.`;
    case "failed":
      return note.message
        ? `Could not save ${note.name || "the book"}: ${note.message}`
        : `Could not save ${note.name || "the book"}.`;
    case "noFolder":
      return "Add a library folder first: books you download go into it.";
  }
}
