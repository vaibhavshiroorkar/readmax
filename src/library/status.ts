// A book's status: the mark the user set by hand, else what its reading
// progress says (docs/DECISIONS.md, 2026-12-23).
import type { BookEntry, ReadMark } from "./books";

export type Status = "toRead" | "notStarted" | "reading" | "finished";

/** In the order the library shows them: what to read next comes first. */
export const STATUS_LABELS: Record<Status, string> = {
  toRead: "To read",
  notStarted: "Not started",
  reading: "Reading",
  finished: "Finished",
};

export const MARKS = ["toRead", "finished"] as const satisfies ReadMark[];

/** False for a mark from a newer Readmax. */
export const isReadMark = (v: unknown): v is ReadMark =>
  MARKS.some((m) => m === v);

export function progressStatus(b: BookEntry): Status {
  if (b.lastOpened === 0) return "notStarted";
  return (b.progress ?? 0) >= 0.99 ? "finished" : "reading";
}

export const statusOf = (b: BookEntry): Status =>
  b.readMark ?? progressStatus(b);
