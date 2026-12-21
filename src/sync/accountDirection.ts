import * as drive from "./drive";
import type { Direction } from "./direction";

const FILE = "direction.json";
type Store = Pick<typeof drive, "listAll" | "create" | "download" | "update">;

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

export function parseMain(text: string): string | null {
  const data = JSON.parse(text) as { version?: unknown; main?: unknown };
  if (
    data?.version === 1 &&
    (data.main === null ||
      (typeof data.main === "string" && /^[\w-]+$/.test(data.main)))
  )
    return data.main;
  throw new Error(
    "Cannot read the account's sync direction. Update Readmax before syncing.",
  );
}

export async function saveMainDevice(
  token: string,
  main: string | null,
  store: Store = drive,
) {
  const current = latest(await store.listAll(token));
  const body = JSON.stringify({ version: 1, main });
  if (current) await store.update(token, current.id, body);
  else await store.create(token, FILE, body);
}

export interface AccountChoice {
  main: string | null;
  devices: string[];
}

// For display only. Every sync reads the account rule before moving data.
let choice: AccountChoice | null = null;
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
  const rule = latest(files);
  const main = rule ? parseMain(await store.download(token, rule.id)) : null;
  const direction: Direction =
    main === null ? "both" : main === self ? "send" : "receive";
  const devices = new Set([self]);
  if (main) devices.add(main);
  for (const file of files) {
    const owner = /^(?:library|positions|places|settings)-([\w-]+)\.json$/.exec(
      file.name,
    );
    if (owner) devices.add(owner[1]);
  }
  choice = { main, devices: [...devices] };
  // The same listing feeds every engine. Past senders can still have files
  // in Drive, including deletes that must not reach the current main device.
  return {
    direction,
    /** The whole listing, for this device's name file (devices.ts). */
    files,
    drive: {
      ...store,
      listFiles: async (_token: string, prefix = "positions-") =>
        files.filter((f) =>
          main === null
            ? f.name.startsWith(prefix)
            : f.name === prefix + main + ".json",
        ),
    },
  };
}

export type Account = Awaited<ReturnType<typeof openAccount>>;
