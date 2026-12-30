// Book files dragged in from File Explorer (src-tauri/src/books/drop.rs).
// Rust adds them; the page shows where to drop and says what arrived.
import { can } from "../../platform/abilities";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import type { BookEntry } from "../books";
import { FORMAT_NAMES } from "../formats";
import { alreadyText } from "../problems";
import { displayTitle } from "../query";
import { logFailure } from "../../util/log";

/** A file the library already has (src-tauri/src/library/problems.rs). */
export interface AlreadyThere {
  name: string;
  path: string;
  hash: string;
}

export interface Dropped {
  added: BookEntry[];
  /** Copied into the folder open in My files; a rescan adds the books. */
  copied: string[];
  /** Already in the library, byte for byte, so not added. */
  already: AlreadyThere[];
  /** Folders and files Readmax does not open. */
  skipped: string[];
  failed: string[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The overlay's line while files hover: null when nothing hovers. */
export function hoverText(books: number | null): string | null {
  if (books === null) return null;
  if (books === 0) return `Readmax adds ${FORMAT_NAMES} files.`;
  return `Drop to add ${plural(books, "book")}`;
}

/** How many reasons the message names. */
const MOST_REASONS = 3;

/** The apps list several failed files under Library problems. A browser keeps
 *  no list of them, so there the message itself says why. */
function why(failed: string[]): string | null {
  if (!failed.length) return null;
  if (failed.length === 1) return `Could not add ${failed[0]}.`;
  const count = `Could not add ${plural(failed.length, "file")}.`;
  if (can.files) return count;
  const rest = failed.length - MOST_REASONS;
  return [
    count,
    ...failed.slice(0, MOST_REASONS),
    ...(rest > 0 ? [`And ${rest} more.`] : []),
  ].join(" ");
}

/** What the library says after a drop. `titleOf` names a book it has. */
export function droppedText(
  d: Dropped,
  titleOf: (hash: string) => string | null = () => null,
): {
  notice: string | null;
  error: string | null;
} {
  const parts: string[] = [];
  if (d.added.length === 1) parts.push(`Added ${displayTitle(d.added[0])}.`);
  else if (d.added.length > 1)
    parts.push(`Added ${plural(d.added.length, "book")}.`);
  if (d.copied.length === 1)
    parts.push(`Added ${d.copied[0]} to the open folder.`);
  else if (d.copied.length > 1)
    parts.push(`Added ${plural(d.copied.length, "book")} to the open folder.`);
  const already = alreadyText(d.already.map((a) => titleOf(a.hash) ?? a.name));
  if (already) parts.push(already);
  if (d.skipped.length)
    parts.push(
      `Left out ${d.skipped.length === 1 ? d.skipped[0] : plural(d.skipped.length, "item")}: Readmax adds ${FORMAT_NAMES} files${can.folders ? ", and folders through Add books" : ""}.`,
    );
  return {
    notice: parts.length ? parts.join(" ") : null,
    error: why(d.failed),
  };
}

/** Listens for drops. Returns how many books hover, or null. */
export function useFileDrop(onDropped: (d: Dropped) => void): number | null {
  const [hover, setHover] = useState<number | null>(null);
  const latest = useRef(onDropped);
  useEffect(() => {
    latest.current = onDropped;
  });
  useEffect(() => {
    const stops = [
      listen<{ books: number | null }>("files:hover", (e) =>
        setHover(e.payload.books),
      ),
      listen<Dropped>("files:dropped", (e) => latest.current(e.payload)),
    ];
    return () => {
      for (const stop of stops)
        stop.then(
          (f) => f(),
          (e: unknown) => logFailure("DROP listen", e),
        );
    };
  }, []);
  return hover;
}
