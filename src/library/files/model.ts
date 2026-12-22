// My files, the parts with no screen: sorting rows, the words in a row, and
// what to say after a change.

/** One row of a folder, as Rust lists it (my_files/ops.rs, Item). */
export interface FileItem {
  /** A path on the PC, a document URI on Android. */
  id: string;
  name: string;
  isDir: boolean;
  size: number;
  /** Unix ms; 0 when the folder does not say. */
  mtime: number;
  /** The book at this path, when the library has one. */
  hash: string | null;
}

export type SortKey = "name" | "type" | "size" | "modified" | "read";

export interface Sort {
  key: SortKey;
  desc: boolean;
}

export const SORT_LABELS: Record<SortKey, string> = {
  name: "Name",
  type: "Type",
  size: "Size",
  modified: "Modified",
  read: "Read",
};

export function typeOf(item: FileItem): string {
  if (item.isDir) return "Folder";
  const dot = item.name.lastIndexOf(".");
  return dot > 0 ? item.name.slice(dot + 1).toUpperCase() : "File";
}

const byName = (a: FileItem, b: FileItem) =>
  a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });

/** Folders first, as file managers do; then by the chosen column, ties by
 *  name. Rows with no value for the column (an unread book's progress)
 *  go last either way. */
export function sortItems(
  items: readonly FileItem[],
  sort: Sort,
  progressOf: (hash: string) => number | null,
): FileItem[] {
  const value = (i: FileItem): number | string | null => {
    switch (sort.key) {
      case "name":
        return null;
      case "type":
        return typeOf(i);
      case "size":
        return i.size;
      case "modified":
        return i.mtime;
      case "read":
        return i.hash ? progressOf(i.hash) : null;
    }
  };
  const sign = sort.desc ? -1 : 1;
  return [...items].sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    const [va, vb] = [value(a), value(b)];
    if (va !== vb) {
      if (va === null) return 1;
      if (vb === null) return -1;
      const diff =
        typeof va === "string"
          ? va.localeCompare(String(vb))
          : va - (vb as number);
      if (diff !== 0) return diff * sign;
    }
    // By name, in the chosen direction when name is the column.
    return byName(a, b) * (sort.key === "name" ? sign : 1);
  });
}

export function formatSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u += 1;
  }
  if (u === 0) return `${n} B`;
  const shown = n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n);
  return `${shown} ${units[u]}`;
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDate(ms: number): string {
  return ms > 0 ? DATE.format(ms) : "";
}

export function progressText(progress: number | null): string {
  return progress === null ? "" : `${Math.round(progress * 100)}%`;
}

/** A row's details on one line, for phone width. */
export function rowLine(item: FileItem, progress: number | null): string {
  const read = progressText(progress);
  return [
    typeOf(item),
    item.isDir ? "" : formatSize(item.size),
    formatDate(item.mtime),
    read && `${read} read`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Every typed word is in the name, ignoring case. */
export function matches(name: string, search: string): boolean {
  const hay = name.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

/** A library folder's own name: "Readmax" for Documents\Readmax, or for an
 *  Android tree whose id is primary:Documents/Readmax. */
export function locationName(path: string): string {
  let p = path;
  if (p.startsWith("content://")) {
    const tree = p.split("/tree/")[1] ?? p;
    try {
      p = decodeURIComponent(tree);
    } catch {
      p = tree;
    }
    p = p.replace(/^[^:/]*:/, "");
  }
  const parts = p.split(/[\\/]+/).filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

export interface Outcome {
  done: number;
  skipped: string[];
  gone: string[];
}

export interface Added {
  added: string[];
  /** Files the library already has, and where. */
  already: { name: string; path: string; hash: string }[];
  skipped: string[];
}

export interface Said {
  notice: string | null;
  error: string | null;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** After a move or a delete: "Moved 2 items.", and what was left alone. */
export function outcomeText(verb: string, out: Outcome): Said {
  return {
    notice: out.done ? `${verb} ${count(out.done, "item")}.` : null,
    error: out.skipped.length ? out.skipped.join(" ") : null,
  };
}

/** After Add files or a drop on an open folder. */
export function addedText(out: Added, into: string): Said {
  const parts: string[] = [];
  if (out.added.length === 1) parts.push(`Added ${out.added[0]} to ${into}.`);
  else if (out.added.length > 1)
    parts.push(`Added ${count(out.added.length, "book")} to ${into}.`);
  if (out.already.length === 1) {
    const [{ name, path }] = out.already;
    parts.push(`${name} is already in your library, at ${path}.`);
  } else if (out.already.length > 1)
    parts.push(`${out.already.length} books are already in your library.`);
  return {
    notice: parts.length ? parts.join(" ") : null,
    error: out.skipped.length ? out.skipped.join(" ") : null,
  };
}
