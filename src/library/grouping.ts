// "Group by" for the library: turns the book list into tiles. Pure, so the
// screen only renders what these functions return.
import type { BookEntry } from "./books";
import { booksUnder, groupTree, type GroupNode } from "./groupTree";
import type { Folder, Shelf } from "./library";
import { collator, compareInSeries } from "./query";

export type GroupBy =
  "none" | "groups" | "series" | "authors" | "tags" | "status" | "folders";

export const GROUP_BY_LABELS: Record<GroupBy, string> = {
  none: "None",
  groups: "Groups",
  series: "Series",
  authors: "Authors",
  tags: "Tags",
  status: "Status",
  folders: "Folders",
};

export interface BookGroup {
  /** Stable within one grouping, like "group:Fiction/Fantasy" or
   *  "author:Ursula Le Guin". */
  key: string;
  name: string;
  books: BookEntry[];
  /** The book whose cover stands for the group. */
  lead: BookEntry;
  /** Books at 99% or more. */
  read: number;
}

export interface Grouping {
  groups: BookGroup[];
  /** Books with no value for the grouping, shown after the tiles. */
  rest: BookEntry[];
  restLabel: string;
}

interface Context {
  shelves: Shelf[];
  folders: Folder[];
}

type Tile = [key: string, name: string];

const REST_LABELS: Record<Exclude<GroupBy, "none">, string> = {
  groups: "Not in a group",
  series: "Not in a series",
  authors: "No author",
  tags: "No tags",
  status: "",
  folders: "Not in a library folder",
};

const STATUS: Tile[] = [
  ["status:notStarted", "Not started"],
  ["status:reading", "Reading"],
  ["status:finished", "Finished"],
];

const isRead = (b: BookEntry) => (b.progress ?? 0) >= 0.99;

/** Books keep the order they come in, except within a series. */
export function groupBooks(
  books: BookEntry[],
  by: Exclude<GroupBy, "none">,
  ctx: Context,
): Grouping {
  if (by === "groups") return byGroups(books, ctx.shelves);
  const tilesOf = tileFinder(by, ctx);
  const found = new Map<string, { name: string; books: BookEntry[] }>();
  const rest: BookEntry[] = [];
  for (const b of books) {
    const tiles = tilesOf(b);
    if (tiles.length === 0) rest.push(b);
    for (const [key, name] of tiles) {
      const g = found.get(key) ?? { name, books: [] };
      g.books.push(b);
      found.set(key, g);
    }
  }
  const groups = [...found].map(([key, g]): BookGroup => {
    if (by === "series") g.books.sort(compareInSeries);
    return tile(key, g.name, g.books);
  });
  if (by === "status") {
    const order = STATUS.map(([key]) => key);
    groups.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  } else {
    groups.sort((a, b) => collator.compare(a.name, b.name));
  }
  return { groups, rest, restLabel: REST_LABELS[by] };
}

function tile(key: string, name: string, books: BookEntry[]): BookGroup {
  return {
    key,
    name,
    books,
    lead: books[0],
    read: books.filter(isRead).length,
  };
}

/** The key of a group's tile, and the path back from it. */
export const groupKey = (path: string) => `group:${path}`;
export const keyPath = (key: string) => key.slice("group:".length);

/** One tile per group that has books in it or below it, in tree order. */
export function groupTiles(
  books: BookEntry[],
  nodes: GroupNode[],
): BookGroup[] {
  return nodes.flatMap((n) => {
    const under = booksUnder(books, n);
    return under.length ? [tile(groupKey(n.path), n.name, under)] : [];
  });
}

/** Your own groups: the top of the tree; nested groups open from there. */
function byGroups(books: BookEntry[], shelves: Shelf[]): Grouping {
  const known = new Set(shelves.map((s) => s.id));
  return {
    groups: groupTiles(books, groupTree(shelves)),
    rest: books.filter((b) => !b.shelves.some((id) => known.has(id))),
    restLabel: REST_LABELS.groups,
  };
}

function tileFinder(
  by: Exclude<GroupBy, "none" | "groups">,
  ctx: Context,
): (b: BookEntry) => Tile[] {
  switch (by) {
    case "series":
      return (b) => (b.series ? [[`series:${b.series}`, b.series]] : []);
    case "authors":
      return (b) => authorNames(b.author).map((a) => [`author:${a}`, a]);
    case "tags":
      return (b) => b.tags.map((t) => [`tag:${t}`, t]);
    case "status":
      return (b) => [STATUS[b.lastOpened === 0 ? 0 : isRead(b) ? 2 : 1]];
    case "folders":
      return (b) => {
        const f = folderOf(b.path, ctx.folders);
        return f === null ? [] : [[`folder:${f}`, f]];
      };
  }
}

/** Splits "A & B", "A; B" and "A and B"; each name once. */
export function authorNames(author: string | null): string[] {
  if (!author) return [];
  const names = author
    .split(/\s*(?:;|&|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

/** The book's folder as a reader would name it, starting at the library
 *  folder's own name: "Books/Comics". Null when no library folder holds it. */
export function folderOf(path: string, folders: Folder[]): string | null {
  const file = readable(path);
  for (const f of folders) {
    const root = readable(f.path);
    if (!file.startsWith(`${root}/`)) continue;
    const rel = file.slice(root.length + 1);
    const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
    const name = lastSegment(root);
    return dir ? `${name}/${dir}` : name;
  }
  return null;
}

/** A path with "/" separators. An Android URI becomes its decoded document
 *  id, "primary:Books/Dune.epub", as `logical()` does in Rust (source.rs). */
export function readable(path: string): string {
  let p = path;
  if (path.startsWith("content://")) {
    const doc = path.lastIndexOf("/document/");
    const tree = path.lastIndexOf("/tree/");
    p =
      doc >= 0
        ? path.slice(doc + "/document/".length)
        : path.slice(tree + "/tree/".length);
    p = decode(p);
  }
  return p.replace(/\\/g, "/").replace(/\/+$/, "");
}

/** Like Rust's lenient percent_decode: each valid %XX becomes its byte, a
 *  malformed escape stays as written, and the bytes read as UTF-8. One odd
 *  file name cannot blank the library. */
function decode(s: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length;) {
    const hex = s.slice(i + 1, i + 3);
    if (s[i] === "%" && /^[0-9a-fA-F]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 3;
    } else {
      const ch = String.fromCodePoint(s.codePointAt(i)!);
      bytes.push(...new TextEncoder().encode(ch));
      i += ch.length;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** "C:/Lib/Books" gives "Books"; Android's "primary:Books" gives "Books". */
function lastSegment(root: string): string {
  const seg = root.slice(root.lastIndexOf("/") + 1);
  return seg.replace(/^[^:]*:/, "") || seg;
}
