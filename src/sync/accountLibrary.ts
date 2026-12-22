// What an account holds, read before this device joins it: nothing is
// written, and nothing is left out in silence. The counts on the opening
// screen and what a join keeps apart both rest on it (join.ts).
import { mergePlaces, type Place } from "../library/places";
import { directionsOf, readRule } from "./accountDirection";
import type { DriveBook } from "./books/plan";
import {
  libraryDeviceOf,
  newestEntries,
  parseLibraryFile,
  type LibraryEntry,
} from "./books/libraryFile";
import { ownerOf } from "./devices";
import type { DriveFile } from "./drive";
import { parsePlacesFile } from "./placesSync";
import { merge, type Registers } from "./registers";
import { parseSettingsFile, settingsDeviceOf } from "./settingsFile";

export interface AccountLibrary {
  /** Hashes of the books it has. */
  books: Set<string>;
  /** Every book its devices list, deleted ones too: the newest entry. */
  entries: Map<string, LibraryEntry>;
  /** Hashes with a copy in its Readmax folder. */
  copies: Set<string>;
  registers: Registers;
  places: Place[];
}

interface Reads {
  download(token: string, id: string): Promise<string>;
}

function attempt<T>(name: string, parse: () => T): { value: T } | null {
  try {
    return { value: parse() };
  } catch (e) {
    console.warn(`JOIN cannot read ${name}:`, e);
    return null;
  }
}

export async function readAccountLibrary(
  token: string,
  files: DriveFile[],
  store: Reads,
  driveBooks: DriveBook[],
): Promise<AccountLibrary> {
  const directions = directionsOf(await readRule(token, files, store), []);
  // A device that only gets has nothing the others take (openAccount).
  const counted = files.filter(
    (f) => directions[ownerOf(f.name) ?? ""] !== "receive",
  );
  async function read<T>(
    mine: (name: string) => boolean,
    parse: (text: string) => T,
  ): Promise<T[]> {
    return Promise.all(
      counted
        .filter((f) => mine(f.name))
        .map(async (f) => {
          const text = await store.download(token, f.id);
          const file = attempt(f.name, () => parse(text));
          if (!file)
            throw new Error(
              "A newer Readmax saved this account's library. Update Readmax on this device, then try again.",
            );
          return file.value;
        }),
    );
  }
  const [lists, settings, places] = await Promise.all([
    read((n) => libraryDeviceOf(n) !== null, parseLibraryFile),
    read((n) => settingsDeviceOf(n) !== null, parseSettingsFile),
    read((n) => /^places-.+\.json$/.test(n), parsePlacesFile),
  ]);
  const entries = newestEntries(lists.map((l) => l.books));
  const copies = new Set(
    driveBooks.filter((c) => !c.trashed).map((c) => c.hash),
  );
  const listed = [...entries.values()].filter((e) => !e.deleted);
  return {
    books: new Set([
      ...listed.map((e) => e.hash),
      ...[...copies].filter((hash) => !entries.get(hash)?.deleted),
    ]),
    entries,
    copies,
    registers: merge(
      {},
      settings.map((s) => s.registers),
    ),
    places: mergePlaces([], ...places),
  };
}
