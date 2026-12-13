// Your own groups as a tree. A group named "Fiction/Fantasy" sits inside
// "Fiction"; the store keeps only the names (no parent column), so sync can
// merge groups by name across devices.
import type { BookEntry } from "./books";
import type { Shelf } from "./library";
import { collator } from "./query";

export interface GroupNode {
  /** "Fiction/Fantasy": the levels as the first group to use them spelled them. */
  path: string;
  /** The last level: "Fantasy". */
  name: string;
  depth: number;
  /** The group's own row. Null for a parent only implied by its children. */
  shelf: Shelf | null;
  /** Every row with this path ignoring case: one, except in data from
   *  before 0.4.16, which allowed "fiction" beside "Fiction". */
  ids: number[];
  children: GroupNode[];
}

/** As Rust's `group_path`: "/" separates levels, each trimmed, empty ones
 *  dropped. "" when nothing is left. */
export function groupPath(name: string): string {
  return name
    .split("/")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("/");
}

export function parentPath(path: string): string | null {
  const i = path.lastIndexOf("/");
  return i < 0 ? null : path.slice(0, i);
}

/** Levels are matched ignoring case; the oldest group's spelling wins. */
export function groupTree(shelves: Shelf[]): GroupNode[] {
  const roots: GroupNode[] = [];
  const nodes = new Map<string, GroupNode>();
  for (const s of [...shelves].sort((a, b) => a.id - b.id)) {
    let siblings = roots;
    let node: GroupNode | null = null;
    for (const [depth, name] of s.name.split("/").entries()) {
      const path: string = node ? `${node.path}/${name}` : name;
      const key = path.toLowerCase();
      let next = nodes.get(key);
      if (!next) {
        next = { path, name, depth, shelf: null, ids: [], children: [] };
        nodes.set(key, next);
        siblings.push(next);
      }
      node = next;
      siblings = next.children;
    }
    if (!node) continue;
    node.shelf ??= s;
    node.ids.push(s.id);
  }
  sortTree(roots);
  return roots;
}

function sortTree(nodes: GroupNode[]) {
  nodes.sort((a, b) => collator.compare(a.name, b.name));
  for (const n of nodes) sortTree(n.children);
}

/** Depth first, in the order the side menu and the picker show them. */
export function flatten(tree: GroupNode[]): GroupNode[] {
  return tree.flatMap((n) => [n, ...flatten(n.children)]);
}

export function findGroup(tree: GroupNode[], path: string): GroupNode | null {
  const key = path.toLowerCase();
  return flatten(tree).find((n) => n.path.toLowerCase() === key) ?? null;
}

function idsUnder(node: GroupNode): Set<number> {
  return new Set(flatten([node]).flatMap((n) => n.ids));
}

/** Books in the group or any group below it, each once. */
export function booksUnder(books: BookEntry[], node: GroupNode): BookEntry[] {
  const ids = idsUnder(node);
  return books.filter((b) => b.shelves.some((id) => ids.has(id)));
}

/** Books placed in the group itself. */
export function booksIn(books: BookEntry[], node: GroupNode): BookEntry[] {
  return books.filter((b) => b.shelves.some((id) => node.ids.includes(id)));
}
