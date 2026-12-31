// Joining a Google account: signing in, or moving the library to another
// one (docs/superpowers/specs/2026-12-22-switch-account-design.md and
// 2026-12-22-sign-in-choice-design.md). The new account is held apart until
// the user goes on; until then nothing is written, in Drive or here. This device's own files and books reach the new account through
// its normal sync afterwards; the other devices' small files are copied
// here, so a device that never switches still has its places and settings
// in the new account.
import { parsePlaces } from "../library/places";
import { directionsOf, readRule } from "./accountDirection";
import { readAccountLibrary } from "./accountLibrary";
import { parseLibraryFile } from "./books/libraryFile";
import type { DriveBook } from "./books/plan";
import type { Direction } from "./direction";
import type { DriveFile } from "./drive";
import { planJoin, type Choice, type LocalLibrary } from "./join";
import { readJoined } from "./keptOut";
import { parseSettingsFile } from "./settingsFile";
import { touches } from "./signals";

export const MOVED_FILE = "moved.json";

/** Files one device writes, holding its part of the library. */
const LIBRARY_FILE =
  /^(?:library|positions|places|settings|marks)-([\w-]+)\.json$/;
/** Every file one device writes, its name file included (devices.ts). */
const DEVICE_FILE =
  /^(?:library|positions|places|settings|marks|device)-([\w-]+)\.json$/;
/** Files the whole account shares. Not its sync directions: those belong to
 *  one account, and a device starts both ways in the next. */
const ACCOUNT_FILES = new Set(["names.json"]);

/** Caches that name files or folders in one account's Drive, or say what
 *  was last sent there. The settings registers and what this device last
 *  held stay: their change times are what lets the new account's merge
 *  tell which change is newest. */
export const ACCOUNT_CACHE_KEYS = [
  "readmax.sync.files",
  "readmax.sync.pushed",
  "readmax.sync.lastSynced",
  "readmax.sync.settingsFiles",
  "readmax.sync.settingsPushed",
  "readmax.sync.placeFiles",
  "readmax.sync.placesPushed",
  "readmax.sync.marksRead",
  "readmax.sync.marksLibrary",
  "readmax.sync.marksPushed",
  "readmax.sync.metaSent",
  "readmax.sync.remoteSeen",
  "readmax.books.folder",
  "readmax.books.seen",
  "readmax.books.seenFolder",
  "readmax.books.pushed",
  "readmax.books.lists",
  "readmax.books.lastSynced",
];

/** The direction of the last sync (direction.ts, turnedFrom): kept when
 *  signing back in to the same account, where it may have changed. */
const DIRECTION_KEYS = [
  "readmax.books.direction",
  "readmax.sync.settingsDirection",
  "readmax.sync.placesDirection",
  "readmax.sync.marksDirection",
];

export function forgetAccountCaches(storage: Pick<Storage, "removeItem">) {
  for (const key of ACCOUNT_CACHE_KEYS) storage.removeItem(key);
}

/** What to copy from the old account: the other devices' files and the
 *  account's own. This device writes its files fresh on its next sync. */
export function carryFiles(files: DriveFile[], self: string): DriveFile[] {
  return files.filter((f) => {
    if (ACCOUNT_FILES.has(f.name)) return true;
    const owner = DEVICE_FILE.exec(f.name)?.[1];
    return owner !== undefined && owner !== self;
  });
}

/** The devices that keep a library in an account's listing. */
export function libraryDevices(files: DriveFile[]): string[] {
  const devices = new Set<string>();
  for (const f of files) {
    const owner = LIBRARY_FILE.exec(f.name)?.[1];
    if (owner) devices.add(owner);
  }
  return [...devices];
}

/** A file to copy, without the deletes in it: they were made under the old
 *  account and must not act in the new one. Null: cannot be read, so it
 *  cannot be cleaned either. */
function withoutDeletes(name: string, body: string): string | null {
  try {
    if (name.startsWith("library-")) {
      const file = parseLibraryFile(body);
      return JSON.stringify({
        ...file,
        books: file.books.filter((b) => !b.deleted),
      });
    }
    if (name.startsWith("places-")) {
      const file = JSON.parse(body) as { version?: unknown; places?: unknown };
      if (file.version !== 1) throw new Error("not version 1");
      return JSON.stringify({
        ...file,
        places: parsePlaces(file.places).filter((p) => !p.deleted),
      });
    }
    if (name.startsWith("marks-")) {
      const file = JSON.parse(body) as { version?: unknown; marks?: unknown };
      if (file.version !== 1 || !Array.isArray(file.marks))
        throw new Error("not version 1");
      // Not parseMarks: it drops the kinds a newer Readmax added.
      const marks = file.marks as { deleted?: unknown }[];
      return JSON.stringify({
        ...file,
        marks: marks.filter((m) => !m.deleted),
      });
    }
    if (name.startsWith("settings-")) {
      const file = parseSettingsFile(body);
      return JSON.stringify({
        ...file,
        registers: Object.fromEntries(
          Object.entries(file.registers).filter(([, r]) => r.v !== null),
        ),
      });
    }
    return body;
  } catch (e) {
    console.warn(`SWITCH left ${name} behind, it cannot be read:`, e);
    return null;
  }
}

export interface Moved {
  to: string;
  at: number;
}

export function parseMoved(text: string): Moved | null {
  try {
    const data = JSON.parse(text) as Partial<Moved> & { version?: unknown };
    if (data?.version === 1 && typeof data.to === "string" && data.to)
      return { to: data.to, at: typeof data.at === "number" ? data.at : 0 };
  } catch {
    // Not ours to read: no marker.
  }
  return null;
}

export interface Store {
  listAll(token: string): Promise<DriveFile[]>;
  download(token: string, id: string): Promise<string>;
  create(token: string, name: string, body: string): Promise<string>;
  update(token: string, id: string, body: string): Promise<void>;
  remove(token: string, id: string): Promise<void>;
}

/** Where the library moved, if a device left a marker in this listing. */
export async function movedTo(
  token: string,
  files: DriveFile[],
  store: Pick<Store, "download">,
): Promise<string | null> {
  const marker = files.find((f) => f.name === MOVED_FILE);
  if (!marker) return null;
  return parseMoved(await store.download(token, marker.id))?.to ?? null;
}

async function put(
  token: string,
  files: DriveFile[],
  name: string,
  body: string,
  store: Store,
) {
  const current = files.find((f) => f.name === name);
  if (current) await store.update(token, current.id, body);
  else await store.create(token, name, body);
}

async function removeMarkers(token: string, store: Store) {
  for (const f of await store.listAll(token))
    if (f.name === MOVED_FILE) await store.remove(token, f.id);
}

/** How `device` syncs under an account's rule. */
async function directionIn(
  token: string,
  files: DriveFile[],
  device: string,
  store: Store,
): Promise<Direction> {
  const rule = await readRule(token, files, store);
  return directionsOf(rule, [device])[device] ?? "both";
}

/** What the opening screen asks, once both sides hold a library. */
export interface Question {
  email: string;
  /** Books on this device, in the account, and in both. */
  here: number;
  there: number;
  both: number;
  devices: number;
  /** The first is recommended. One only, when the account's direction for
   *  this device allows no other. */
  choices: Choice[];
}

export interface SwitchDeps {
  store: Store;
  device: string;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  now(): number;
  /** The account in use now; null when signed out: this is a sign-in. */
  oldToken(): Promise<string | null>;
  whoAmI(token: string): Promise<string | null>;
  /** Shows the account picker and signs the chosen account in, held
   *  apart: the old one (`from`, its email) stays in use. Returns the new
   *  access token. */
  begin(from: string | null): Promise<string>;
  /** Makes the held account the one in use and lets the old one go. */
  commit(): Promise<void>;
  /** Drops the held account; the old one stays in use. */
  cancel(): Promise<void>;
  /** What this device holds. */
  local(): Promise<LocalLibrary>;
  /** The book copies in the account's Drive. Writes nothing. */
  driveBooks(token: string): Promise<DriveBook[]>;
  setPlaces(places: LocalLibrary["places"]): void;
  /** Whose library to use; null: neither, stay as it was. */
  choose(question: Question): Promise<Choice | null>;
}

/** Why a choice was made: by the user, or for a side that was empty. */
export type Why = "asked" | "emptyAccount" | "emptyDevice";

export type SwitchResult =
  | {
      kind: "joined";
      from: string | null;
      to: string;
      choice: Choice;
      why: Why;
    }
  /** Signed back in to the account this device used last. */
  | { kind: "resumed"; to: string }
  | { kind: "same" }
  | { kind: "cancelled" };

const sameEmail = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

const holdsNothing = (l: LocalLibrary) =>
  l.books.length === 0 &&
  l.places.every((p) => p.deleted) &&
  !touches(Object.keys(l.snap), "group.", "tierList.");

const CHOICES: Record<Direction, Choice[]> = {
  both: ["combine", "mine", "theirs"],
  send: ["mine"],
  receive: ["theirs"],
};

/** The account being left: what to copy from it, and its marker. */
async function readOld(token: string, deps: SwitchDeps) {
  const { store } = deps;
  const from = await deps.whoAmI(token);
  if (!from) throw new Error("Google did not say which account is in use.");
  const files = await store.listAll(token);
  const carry = await Promise.all(
    carryFiles(files, deps.device).map(async (f) => ({
      name: f.name,
      body: withoutDeletes(f.name, await store.download(token, f.id)),
    })),
  );
  const marker = files.find((f) => f.name === MOVED_FILE);
  return {
    token,
    from,
    files,
    carry,
    markerBefore: marker ? await store.download(token, marker.id) : null,
  };
}
type Old = Awaited<ReturnType<typeof readOld>>;

/** Whose library to use in the account `token` opened. */
async function decide(
  token: string,
  to: string,
  files: DriveFile[],
  local: LocalLibrary,
  deps: SwitchDeps,
) {
  const copies = await deps.driveBooks(token);
  const account = await readAccountLibrary(token, files, deps.store, copies);
  const direction = await directionIn(token, files, deps.device, deps.store);
  const devices = libraryDevices(files).length;
  const accountEmpty = devices === 0 && account.books.size === 0;
  if (accountEmpty && direction === "receive")
    throw new Error(
      `This device is set to Get only in ${to}, and nothing is saved there to get. On a device signed in there, set it to Both ways under Devices, then try again.`,
    );
  if (accountEmpty)
    return { account, choice: "mine" as Choice, why: "emptyAccount" as Why };
  if (holdsNothing(local))
    return { account, choice: "theirs" as Choice, why: "emptyDevice" as Why };
  const choice = await deps.choose({
    email: to,
    here: local.books.length,
    there: account.books.size,
    both: local.books.filter((b) => account.books.has(b.hash)).length,
    devices,
    choices: CHOICES[direction],
  });
  return { account, choice, why: "asked" as Why };
}

type Values = Record<string, string | null>;

/** Puts `values` in storage, null for none; returns what undoes it. */
function write(storage: SwitchDeps["storage"], values: Values) {
  const put = (all: Values) => {
    for (const [k, v] of Object.entries(all))
      if (v === null) storage.removeItem(k);
      else storage.setItem(k, v);
  };
  const before = Object.fromEntries(
    Object.keys(values).map((k) => [k, storage.getItem(k)]),
  );
  put(values);
  return () => put(before);
}

/** Tells the old account's other devices, and copies their files over. */
async function moveOver(
  old: Old,
  newToken: string,
  to: string,
  files: DriveFile[],
  { store, now }: SwitchDeps,
) {
  const marker = JSON.stringify({ version: 1, to, at: now() });
  await put(old.token, old.files, MOVED_FILE, marker, store);
  const taken = new Set(files.map((f) => f.name));
  for (const f of old.carry)
    if (f.body !== null && !taken.has(f.name))
      await store.create(newToken, f.name, f.body);
}

/** Signs in, or moves to another account when one is in use. */
export async function switchAccount(deps: SwitchDeps): Promise<SwitchResult> {
  const { store, storage } = deps;
  const oldToken = await deps.oldToken();
  const old = oldToken ? await readOld(oldToken, deps) : null;
  const from = old?.from ?? null;

  const newToken = await deps.begin(from);
  // What to take back if the new account cannot be put in use.
  const undo: (() => void | Promise<void>)[] = [];
  try {
    const to = await deps.whoAmI(newToken);
    if (!to) throw new Error("Google did not say which account was chosen.");
    if (sameEmail(from, to)) {
      await deps.cancel();
      return { kind: "same" };
    }
    if (!old && sameEmail(readJoined(storage)?.account ?? null, to)) {
      forgetAccountCaches(storage);
      await deps.commit();
      return { kind: "resumed", to };
    }
    const files = await store.listAll(newToken);
    const local = await deps.local();
    const { account, choice, why } = await decide(
      newToken,
      to,
      files,
      local,
      deps,
    );
    if (!choice) {
      await deps.cancel();
      return { kind: "cancelled" };
    }

    if (old) {
      if (choice !== "theirs") {
        undo.push(() =>
          old.markerBefore === null
            ? removeMarkers(old.token, store)
            : put(old.token, old.files, MOVED_FILE, old.markerBefore, store),
        );
        await moveOver(old, newToken, to, files, deps);
      }
      await removeMarkers(newToken, store);
    }

    const plan = planJoin({
      choice,
      hold: why === "asked",
      local,
      account,
      storage,
      email: to,
      now: deps.now(),
    });
    const noDirection = Object.fromEntries(
      DIRECTION_KEYS.map((k) => [k, null]),
    );
    undo.push(write(storage, { ...plan.storage, ...noDirection }));
    undo.push(() => deps.setPlaces(local.places));
    deps.setPlaces(plan.places);
    // Before the commit: closing Readmax between the two must not leave one
    // account's caches to the other. The old account only rebuilds them.
    forgetAccountCaches(storage);
    await deps.commit();
    return { kind: "joined", from, to, choice, why };
  } catch (e) {
    for (const step of undo.reverse())
      try {
        await step();
      } catch (err) {
        console.warn("SWITCH could not take a step back:", err);
      }
    await deps
      .cancel()
      .catch((err: unknown) =>
        console.warn("SWITCH could not drop the new account:", err),
      );
    throw e;
  }
}
