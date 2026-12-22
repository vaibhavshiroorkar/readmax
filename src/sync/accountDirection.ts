// The account's sync directions: one file in Drive, `direction.json`, with
// a direction for each device, so any device can set any other
// (docs/superpowers/specs/2026-12-22-waiting-books-design.md, "Direction
// per device").
import * as drive from "./drive";
import type { Direction } from "./direction";
import { ownerOf } from "./devices";

const FILE = "direction.json";
type Store = Pick<typeof drive, "listAll" | "create" | "download" | "update">;

/** Device id to direction. A device left out syncs both ways. */
export type Directions = Partial<Record<string, Exclude<Direction, "both">>>;

/** What the file says. Before 0.5.5 it only named a main device, which
 *  sends while every other device gets: `devices` is then null. */
export interface Rule {
  main: string | null;
  devices: Directions | null;
}

const NO_RULE: Rule = { main: null, devices: null };

function latest(files: drive.DriveFile[]) {
  // Two first saves can both create a file. Drive supplies the clock.
  return files
    .filter((f) => f.name === FILE)
    .sort(
      (a, b) =>
        Date.parse(b.modifiedTime) - Date.parse(a.modifiedTime) ||
        b.id.localeCompare(a.id),
    )[0];
}

const isId = (v: unknown): v is string =>
  typeof v === "string" && /^[\w-]+$/.test(v);

function isDirections(v: unknown): v is Directions {
  return (
    !!v &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    Object.entries(v).every(
      ([id, d]) => isId(id) && (d === "send" || d === "receive"),
    )
  );
}

export function parseRule(text: string): Rule {
  const data = JSON.parse(text) as Partial<Rule> & { version?: unknown };
  const main = data?.main;
  const devices = data?.devices;
  if (data?.version === 1 && (main === null || isId(main))) {
    if (devices === undefined) return { main, devices: null };
    if (isDirections(devices)) return { main, devices };
  }
  if (data?.version === 2 && isDirections(devices))
    return { main: null, devices };
  throw new Error(
    "Cannot read the account's sync direction. Update Readmax before syncing.",
  );
}

/** Versions before 0.5.5 read version 1 and only `main`, and stop syncing on
 *  any other version. So version 1 is for a rule they would follow the same
 *  way; any other mix makes them stop, which moves nothing. Ignoring the
 *  mix, an old phone set to only get would go on sending its deletes. */
function buildRule(devices: Directions, known: Iterable<string>): string {
  const all = new Set([...known, ...Object.keys(devices)]);
  const senders = [...all].filter((id) => devices[id] === "send");
  const others = [...all].filter((id) => devices[id] !== "send");
  const main =
    Object.keys(devices).length === 0
      ? null
      : senders.length === 1 && others.every((id) => devices[id])
        ? senders[0]
        : undefined;
  return JSON.stringify(
    main === undefined
      ? { version: 2, devices }
      : { version: 1, main, devices },
  );
}

function owners(files: drive.DriveFile[]): Set<string> {
  return new Set(
    files.map((f) => ownerOf(f.name)).filter((id): id is string => !!id),
  );
}

export function directionsOf(rule: Rule, known: Iterable<string>): Directions {
  if (rule.devices) return rule.devices;
  const { main } = rule;
  if (main === null) return {};
  return Object.fromEntries(
    [...new Set([main, ...known])].map((id) => [
      id,
      id === main ? "send" : "receive",
    ]),
  );
}

export async function readRule(
  token: string,
  files: drive.DriveFile[],
  store: Pick<Store, "download">,
): Promise<Rule> {
  const file = latest(files);
  return file ? parseRule(await store.download(token, file.id)) : NO_RULE;
}

async function writeRule(
  token: string,
  files: drive.DriveFile[],
  devices: Directions,
  known: Iterable<string>,
  store: Store,
) {
  const current = latest(files);
  const body = buildRule(devices, known);
  if (current) await store.update(token, current.id, body);
  else await store.create(token, FILE, body);
}

/** Changes one device's entry in the newest copy of the rule. */
async function change(
  token: string,
  id: string,
  direction: Direction,
  store: Store,
  gone = false,
) {
  const files = await store.listAll(token);
  const known = owners(files);
  if (gone) known.delete(id);
  const before = directionsOf(await readRule(token, files, store), known);
  if ((before[id] ?? "both") === direction) return;
  const next = { ...before };
  if (direction === "both") delete next[id];
  else next[id] = direction;
  await writeRule(token, files, next, known, store);
  if (choice) choice = next;
}

export function saveDirection(
  token: string,
  id: string,
  direction: Direction,
  store: Store = drive,
) {
  return change(token, id, direction, store);
}

/** After a device was removed: if it comes back, it starts both ways. */
export function forgetDirection(
  token: string,
  id: string,
  store: Store = drive,
) {
  return change(token, id, "both", store, true);
}

// For display only. Every sync reads the account rule before moving data.
let choice: Directions | null = null;
export function accountChoice() {
  return choice;
}
export function clearAccountChoice() {
  choice = null;
}

export async function openAccount(
  token: string,
  self: string,
  store: Store = drive,
) {
  const files = await store.listAll(token);
  const rule = await readRule(token, files, store);
  // With only a main device named, this device is one of the others even if
  // it has no file yet: a device that only gets may never have written one.
  const known = owners(files).add(self);
  const directions = directionsOf(rule, known);
  // Written out once, so that a device that joins later starts both ways.
  if (!rule.devices && rule.main !== null)
    await writeRule(token, files, directions, known, store);
  choice = directions;
  const direction: Direction = directions[self] ?? "both";
  // The same listing feeds every engine. A device that only gets can still
  // have files in Drive from before, with changes nobody should take.
  const counts = (f: drive.DriveFile) => {
    const owner = ownerOf(f.name);
    return !owner || owner === self || directions[owner] !== "receive";
  };
  return {
    direction,
    /** The whole listing, for this device's name file (devices.ts). */
    files,
    drive: {
      ...store,
      listFiles: async (_token: string, prefix = "positions-") =>
        files.filter((f) => f.name.startsWith(prefix) && counts(f)),
    },
  };
}

export type Account = Awaited<ReturnType<typeof openAccount>>;
