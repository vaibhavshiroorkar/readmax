// Joining an account that may hold another library (docs/superpowers/specs/
// 2026-12-22-sign-in-choice-design.md). A join deletes nothing on either
// side: deletes made before it are dropped here, and what is here is dated
// after the account's. Works out what to store and stores nothing itself, so
// the caller can take it back when the sign-in fails.
import type { Place } from "../library/places";
import type { AccountLibrary } from "./accountLibrary";
import type { LocalBook, LocalDeleted } from "./books/plan";
import { HELD_KEY, ORIGINS_KEY } from "./books/turn";
import { JOINED_KEY, KEPT_OUT_KEY, type KeptOut } from "./keptOut";
import { isPlainSetting } from "./prefs";
import {
  parseRegisters,
  stamp,
  type Known,
  type Register,
  type Registers,
  type Snapshot,
} from "./registers";
import { REGISTERS_KEY, SEEN_KEY } from "./settingsSync";

/** Whose library counts: both, this device's, or the account's. */
export type Choice = "combine" | "mine" | "theirs";

export interface LocalLibrary {
  books: LocalBook[];
  deleted: LocalDeleted[];
  snap: Snapshot;
  known: Known;
  places: Place[];
}

export interface JoinInput {
  choice: Choice;
  /** Keep the other side's things apart. False when nobody was asked: one
   *  side was empty, so there is nothing to choose between. */
  hold: boolean;
  local: LocalLibrary;
  account: AccountLibrary;
  storage: Pick<Storage, "getItem">;
  email: string;
  now: number;
}

export interface JoinPlan {
  /** localStorage keys to write. */
  storage: Record<string, string>;
  places: Place[];
}

/** Under every time an account can hold, so the account's value wins. */
const LOSES = -1;

export function planJoin(input: JoinInput): JoinPlan {
  const kept: KeptOut = {
    here: { books: [], keys: [], places: [] },
    there: { books: [], keys: [], places: [] },
  };
  const { origins, held } = joinBooks(input, kept);
  const registers = joinRegisters(input, kept);
  const places = joinPlaces(input, kept);
  const values = {
    [ORIGINS_KEY]: origins,
    [HELD_KEY]: held,
    [REGISTERS_KEY]: registers,
    [SEEN_KEY]: input.local.snap,
    [KEPT_OUT_KEY]: kept,
    [JOINED_KEY]: { account: input.email, at: input.now },
  };
  return {
    storage: Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)]),
    ),
    places,
  };
}

function load(storage: JoinInput["storage"], key: string): unknown {
  return JSON.parse(storage.getItem(key) ?? "null");
}

function joinBooks(
  { choice, hold, local, account, storage, now }: JoinInput,
  kept: KeptOut,
) {
  const here = new Set(local.books.map((b) => b.hash));
  if (hold && choice === "mine")
    kept.there.books = [...account.books].filter((h) => !here.has(h));
  if (hold && choice === "theirs")
    kept.here.books = [...here].filter((h) => !account.books.has(h));

  const origins = {
    ...(load(storage, ORIGINS_KEY) as Record<string, number> | null),
  };
  for (const hash of here) {
    const entry = account.entries.get(hash);
    origins[hash] = Math.max(now, entry?.deleted ? entry.at + 1 : 0);
  }
  // Held (turn.ts): a delete made here that the account never hears of, and
  // a copy there that perhaps no other device lists.
  const held: Record<string, number> = {};
  for (const hash of account.copies) if (!here.has(hash)) held[hash] = 0;
  for (const d of local.deleted) held[d.hash] = d.deletedAt;
  return { origins, held };
}

function joinRegisters(
  { choice, hold, local, account, storage, now }: JoinInput,
  kept: KeptOut,
): Registers {
  const prev = load(storage, REGISTERS_KEY);
  const own = stamp(
    prev ? parseRegisters(prev) : null,
    load(storage, SEEN_KEY) as Snapshot | null,
    local.snap,
    now,
    local.known,
  );
  const joined: Registers = {};
  for (const [key, r] of Object.entries(own)) {
    // Removed under the old account: no news for this one.
    if (r.v === null) continue;
    const there = account.registers[key] as Register | undefined;
    const has = there !== undefined && there.v !== null;
    joined[key] = r;
    if (choice === "mine")
      joined[key] = { v: r.v, at: Math.max(now, (there?.at ?? 0) + 1) };
    else if (there?.v === null)
      joined[key] = { v: r.v, at: Math.max(r.at, there.at + 1) };
    else if (choice === "theirs" && (has || isPlainSetting(key)))
      joined[key] = { v: r.v, at: LOSES };
    if (hold && choice === "theirs" && !has && !isPlainSetting(key))
      kept.here.keys.push(key);
  }
  if (hold && choice === "mine")
    kept.there.keys = Object.entries(account.registers)
      .filter(([key, r]) => r.v !== null && !(key in joined))
      .map(([key]) => key);
  return joined;
}

function joinPlaces(
  { choice, hold, local, account, now }: JoinInput,
  kept: KeptOut,
): Place[] {
  const theirs = new Map(account.places.map((p) => [p.id, p]));
  const own = local.places.filter((p) => !p.deleted);
  if (hold && choice === "mine") {
    const mine = new Set(own.map((p) => p.id));
    kept.there.places = account.places
      .filter((p) => !p.deleted && !mine.has(p.id))
      .map((p) => p.id);
  }
  return own.map((p) => {
    const there = theirs.get(p.id);
    if (hold && choice === "theirs" && (!there || there.deleted))
      kept.here.places.push(p.id);
    if (choice === "mine")
      return {
        ...p,
        updatedAt: Math.max(now, (there?.updatedAt ?? 0) + 1),
        ...(p.placedAt !== undefined && {
          placedAt: Math.max(now, (there?.placedAt ?? 0) + 1),
        }),
      };
    if (there?.deleted)
      return { ...p, updatedAt: Math.max(p.updatedAt, there.updatedAt + 1) };
    return choice === "theirs" && there ? there : p;
  });
}
