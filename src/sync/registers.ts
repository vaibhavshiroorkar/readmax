// Settings and library organization as sync sees them: a flat map of keys,
// each holding a value and the time it last changed. Every device writes its
// whole map to its own file; merging takes the newest value per key, so a
// theme changed on the phone and a group made on the PC both survive
// (docs/superpowers/specs/2026-12-15-book-sync-design.md, "Everything 1:1").

export type Json =
  string | number | boolean | null | Json[] | { [key: string]: Json };

/** One key's value. `v: null` means removed: a deleted group, a cleared tag. */
export interface Register {
  v: Json;
  /** Unix ms of the change, on the device that made it. 0: never changed
   *  here, so any other device's value wins. */
  at: number;
}

export type Registers = Record<string, Register>;

/** What this device holds now: key to value. A key that is missing is
 *  removed, unless `known` says this device cannot hold it yet. */
export type Snapshot = Record<string, Json>;

/** Whether this device can hold `key` now. A book's tag cannot be held
 *  while the book is not in this library; its register is kept, untouched. */
export type Known = (key: string) => boolean;

const same = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b);

/** This device's registers after its own changes since the last sync.
 *  `seen` is what it held right after that sync applied the merge: a key
 *  that differs from it was changed here. Comparing with `prev` instead
 *  would count a value this version could not apply (a theme from a newer
 *  Readmax) as an edit, and send the old value back to every device. With
 *  no earlier sync, everything held here is stamped `firstAt`: 0 when other
 *  devices already sync, so a fresh install's defaults never override what
 *  they chose. */
export function stamp(
  prev: Registers | null,
  seen: Snapshot | null,
  snap: Snapshot,
  now: number,
  known: Known,
  firstAt = 0,
): Registers {
  if (!prev || !seen) {
    const first: Registers = { ...(prev ?? {}) };
    for (const [key, v] of Object.entries(snap))
      if (!first[key]) first[key] = { v, at: firstAt };
    return first;
  }
  const out: Registers = { ...prev };
  for (const [key, v] of Object.entries(snap)) {
    if (!(key in seen) || !same(seen[key], v)) out[key] = { v, at: now };
  }
  for (const key of Object.keys(seen)) {
    if (key in snap || !known(key) || out[key]?.v === null) continue;
    out[key] = { v: null, at: now };
  }
  return out;
}

/** True when `a` wins over `b`: newer, or on a tie the larger value, so
 *  every device picks the same one without talking to the others. */
function wins(a: Register, b: Register): boolean {
  if (a.at !== b.at) return a.at > b.at;
  return JSON.stringify(a.v) > JSON.stringify(b.v);
}

/** The newest register per key across this device's and the others'. */
export function merge(own: Registers, others: readonly Registers[]): Registers {
  const out: Registers = { ...own };
  for (const regs of others) {
    for (const [key, r] of Object.entries(regs)) {
      const seen = out[key];
      if (!seen || wins(r, seen)) out[key] = r;
    }
  }
  return out;
}

/** The values of `kept` that `other` removed later, just newer than that:
 *  merged in, they undo the removals (direction.ts, turnedFrom). */
export function revived(kept: Registers, other: Registers): Registers {
  const out: Registers = {};
  for (const [key, r] of Object.entries(kept)) {
    const gone = other[key];
    if (r.v !== null && gone?.v === null && gone.at >= r.at)
      out[key] = { v: r.v, at: gone.at + 1 };
  }
  return out;
}

export interface Changes {
  set: Snapshot;
  remove: string[];
}

/** What this device must change to match `merged`. Keys it cannot hold yet
 *  are left for a later sync. */
export function changes(
  merged: Registers,
  snap: Snapshot,
  known: Known,
): Changes {
  const set: Snapshot = {};
  const remove: string[] = [];
  for (const [key, r] of Object.entries(merged)) {
    if (!known(key)) continue;
    if (r.v === null) {
      if (key in snap) remove.push(key);
    } else if (!(key in snap) || !same(snap[key], r.v)) {
      set[key] = r.v;
    }
  }
  return { set, remove };
}

/** Keeps only well-formed registers: one bad entry should not cost the rest. */
export function parseRegisters(value: unknown): Registers {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Registers = {};
  for (const [key, r] of Object.entries(value as Record<string, unknown>)) {
    if (!r || typeof r !== "object") continue;
    const { v, at } = r as { v?: unknown; at?: unknown };
    if (v === undefined || typeof at !== "number" || !Number.isFinite(at))
      continue;
    out[key] = { v: v as Json, at };
  }
  return out;
}
