// Selecting several books in the library, and picking the group they go to.
// Pure, so the screen keeps only the set of selected hashes.
import { groupPath, type GroupNode } from "./groupTree";

export function toggle(sel: ReadonlySet<string>, hash: string): Set<string> {
  const next = new Set(sel);
  if (next.has(hash)) next.delete(hash);
  else next.add(hash);
  return next;
}

/** Shift-click: every book between the last clicked one and this one, in the
 *  order the grid shows them. A start outside this grid selects one book. */
export function selectRange(
  sel: ReadonlySet<string>,
  order: string[],
  from: string | null,
  to: string,
): Set<string> {
  const next = new Set(sel);
  const a = from === null ? -1 : order.indexOf(from);
  const b = order.indexOf(to);
  if (a < 0 || b < 0) {
    next.add(to);
    return next;
  }
  for (const h of order.slice(Math.min(a, b), Math.max(a, b) + 1)) next.add(h);
  return next;
}

export interface GroupChoice {
  /** Groups whose path holds the typed text; all of them for no text. */
  matches: GroupNode[];
  /** The group at the typed path, ignoring case: adding uses it (and makes
   *  its row when it is only implied by its subgroups). */
  exact: GroupNode | null;
  /** The typed name cleaned into a path: " a // b " is "a/b". */
  name: string;
  /** True when the typed path is new, so "New group" can make it. */
  canCreate: boolean;
}

/** Gives each level the case an existing group spells it with, as the store
 *  does (`adopt_case` in groups.rs): "fiction/New" becomes "Fiction/New". */
function adoptCase(path: string, nodes: GroupNode[]): string {
  if (!path) return path;
  const known = new Map(nodes.map((g) => [g.path.toLowerCase(), g.path]));
  let out = "";
  for (const level of path.split("/")) {
    const next = out ? `${out}/${level}` : level;
    out = known.get(next.toLowerCase()) ?? next;
  }
  return out;
}

/** `nodes` is the flattened tree, in the order the picker lists it. */
export function pickGroup(nodes: GroupNode[], typed: string): GroupChoice {
  const text = typed.trim().toLowerCase();
  const name = adoptCase(groupPath(typed), nodes);
  const matches = nodes.filter((g) => g.path.toLowerCase().includes(text));
  const exact =
    nodes.find((g) => g.path.toLowerCase() === name.toLowerCase()) ?? null;
  return { matches, exact, name, canCreate: name !== "" && exact === null };
}
