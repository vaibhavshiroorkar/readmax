// Sections within a book list, with the group tiles of the same level.
import type { BookEntry } from "./books";
import type { GroupTile } from "./groupTree";
import type { Folder } from "./library";
import { collator } from "./query";

export type SectionBy =
  "none" | "series" | "authors" | "tags" | "status" | "folders";

export const SECTION_LABELS: Record<SectionBy, string> = {
  none: "None",
  series: "Series",
  authors: "Authors",
  tags: "Tags",
  status: "Status",
  folders: "Folders",
};

export interface BookSection {
  key: string;
  name: string;
  /** Group tiles holding a book of this section, before its books. */
  tiles: GroupTile[];
  books: BookEntry[];
}

type Section = [key: string, name: string];

const REST_LABELS: Record<Exclude<SectionBy, "none">, string> = {
  series: "Not in a series",
  authors: "No author",
  tags: "No tags",
  status: "",
  folders: "Not in a library folder",
};

const STATUS: Section[] = [
  ["status:notStarted", "Not started"],
  ["status:reading", "Reading"],
  ["status:finished", "Finished"],
];

const isRead = (b: BookEntry) => (b.progress ?? 0) >= 0.99;

/** Books keep the order of the current list within each section, and tiles
 *  the order of `tiles`. A tile goes in every section one of its books is
 *  in, as a book with two tags shows under both; a group with no books is
 *  in none (the page shows it above the sections). */
export function bookSections(
  books: BookEntry[],
  by: Exclude<SectionBy, "none">,
  folders: Folder[],
  tiles: GroupTile[] = [],
): BookSection[] {
  const sectionsOf = sectionFinder(by, folders);
  const found = new Map<string, BookSection>();
  const section = ([key, name]: Section) => {
    const s = found.get(key) ?? { key, name, tiles: [], books: [] };
    found.set(key, s);
    return s;
  };
  const rest: Section = ["rest", REST_LABELS[by]];
  const keysOf = (b: BookEntry) => {
    const s = sectionsOf(b);
    return s.length === 0 ? [rest] : s;
  };
  for (const tile of tiles) {
    const keys = new Map(tile.members.flatMap(keysOf));
    for (const key of keys) section(key).tiles.push(tile);
  }
  for (const b of books)
    for (const key of keysOf(b)) section(key).books.push(b);
  const last = found.get("rest");
  found.delete("rest");
  const sections = [...found.values()];
  if (by === "status") {
    const order = STATUS.map(([key]) => key);
    sections.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  } else {
    sections.sort((a, b) => collator.compare(a.name, b.name));
  }
  if (last) sections.push(last);
  return sections;
}

function sectionFinder(
  by: Exclude<SectionBy, "none">,
  folders: Folder[],
): (b: BookEntry) => Section[] {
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
        const f = folderOf(b.path, folders);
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
