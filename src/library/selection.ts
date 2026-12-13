// Selecting several books in the library, and picking the group they go to.
// Pure, so the screen keeps only the set of selected hashes.
import type { Shelf } from "./library";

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
  matches: Shelf[];
  /** A group with the typed name, ignoring case: adding uses it. */
  exact: Shelf | null;
  /** True when the typed name is new, so "New group" can make it. */
  canCreate: boolean;
}

export function pickGroup(shelves: Shelf[], typed: string): GroupChoice {
  const text = typed.trim().toLowerCase();
  const matches = shelves.filter((s) => s.name.toLowerCase().includes(text));
  const exact = shelves.find((s) => s.name.toLowerCase() === text) ?? null;
  return { matches, exact, canCreate: text !== "" && exact === null };
}
