// What a join left apart (docs/superpowers/specs/
// 2026-12-22-sign-in-choice-design.md): this device's things the account
// does not get (`here`), and the account's things this device does not take
// (`there`). Every sync filters by it. Nothing is deleted on either side, so
// emptying a side is all it takes to join the rest later.
import { keyParts } from "./organization";
import type { Registers } from "./registers";

export interface Side {
  /** Book hashes. */
  books: string[];
  /** Settings keys: groups, tags, titles, reading marks, sites (registers.ts). */
  keys: string[];
  /** Place ids. */
  places: string[];
}
export interface KeptOut {
  here: Side;
  there: Side;
}
type Kind = keyof Side;
type Reads = Pick<Storage, "getItem">;
type Writes = Pick<Storage, "getItem" | "setItem">;

export const KEPT_OUT_KEY = "readmax.sync.keptOut";
/** The account this device last joined, and when. */
export const JOINED_KEY = "readmax.sync.joined";

export interface Joined {
  account: string;
  /** Unix ms; 0 for an account in use since before joins were noted. */
  at: number;
}

export function readJoined(storage: Reads): Joined | null {
  const text = storage.getItem(JOINED_KEY);
  return text === null ? null : (JSON.parse(text) as Joined);
}

/** Notes the account in use, so that signing back in to it asks nothing. One
 *  from before joins were noted has no join time. */
export function noteAccount(storage: Writes, account: string) {
  const joined = readJoined(storage);
  if (joined?.account === account) return;
  const note: Joined = { account, at: joined?.at ?? 0 };
  storage.setItem(JOINED_KEY, JSON.stringify(note));
}

/** Deletes up to this moment were made before the two sides met, so they do
 *  not act on this device. */
export const joinedAt = (storage: Reads) => readJoined(storage)?.at ?? 0;

const emptySide = (): Side => ({ books: [], keys: [], places: [] });

export function readKeptOut(storage: Reads): KeptOut {
  const text = storage.getItem(KEPT_OUT_KEY);
  // Written only here and by join.ts. Unreadable must fail loudly: read as
  // empty, everything kept apart would sync by itself.
  return text === null
    ? { here: emptySide(), there: emptySide() }
    : (JSON.parse(text) as KeptOut);
}

export function joinKept(storage: Writes, side: keyof KeptOut) {
  const kept = { ...readKeptOut(storage), [side]: emptySide() };
  storage.setItem(KEPT_OUT_KEY, JSON.stringify(kept));
}

/** `regs` without what stays apart: a key by itself, or with its book or
 *  group. */
export function withoutKeys(regs: Registers, ...sides: Side[]): Registers {
  const keys = new Set(sides.flatMap((s) => s.keys));
  const books = new Set(sides.flatMap((s) => s.books));
  if (!keys.size && !books.size) return regs;
  const out = (key: string) => {
    const { group, book } = keyParts(key);
    return keys.has(key) || keys.has(group ?? "") || books.has(book ?? "");
  };
  return Object.fromEntries(Object.entries(regs).filter(([key]) => !out(key)));
}

/** Lets go of what both sides have by now: the user added the same book
 *  here, or another device added it there. Returns what is still apart. */
export function settleKept(
  storage: Writes,
  kind: Kind,
  has: { here(id: string): boolean; there(id: string): boolean },
): KeptOut {
  const kept = readKeptOut(storage);
  const settle = (side: Side, met: (id: string) => boolean): Side => {
    const gone = side[kind].filter(met);
    if (!gone.length) return side;
    const left = { ...side, [kind]: side[kind].filter((id) => !met(id)) };
    // A book's tags and groups go with it.
    if (kind === "books")
      left.keys = side.keys.filter(
        (key) => !gone.includes(keyParts(key).book ?? ""),
      );
    return left;
  };
  const next = {
    here: settle(kept.here, has.there),
    there: settle(kept.there, has.here),
  };
  if (next.here !== kept.here || next.there !== kept.there)
    storage.setItem(KEPT_OUT_KEY, JSON.stringify(next));
  return next;
}
