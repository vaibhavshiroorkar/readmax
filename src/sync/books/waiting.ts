// Books other devices list that Drive has no copy of: which are worth
// waiting for, and which device they wait for
// (docs/superpowers/specs/2026-12-22-waiting-books-design.md). Only the
// count comes from here; nothing is deleted or trashed because of it.
import type { DeviceKind } from "../deviceFile";
import { isOld, type UploadNote } from "../devices";
import type { LibraryEntry } from "./libraryFile";

export interface DeviceList {
  device: string;
  books: LibraryEntry[];
}

export interface HolderInfo {
  kind: DeviceKind | null;
  name: string | null;
  /** Null on a version that does not say. */
  uploads: UploadNote | null;
}

/** How many books wait for one device. */
export interface WaitingOn extends HolderInfo {
  books: number;
}

/** The devices that can still upload each book, last seen first. Left out:
 *  an empty file (size 0; a size not given counts), and a book that only
 *  devices not seen for 30 days list. */
export function waitingHolders(
  hashes: string[],
  lists: DeviceList[],
  lastSeen: Map<string, number>,
  now: number,
): Map<string, string[]> {
  const seen = (device: string) => lastSeen.get(device) ?? 0;
  const active = lists
    .filter((l) => !isOld(seen(l.device), now))
    .sort((a, b) => seen(b.device) - seen(a.device));
  const wanted = new Set(hashes);
  const holders = new Map<string, string[]>();
  for (const { device, books } of active)
    for (const b of books) {
      if (!wanted.has(b.hash) || b.deleted || b.size === 0) continue;
      holders.set(b.hash, [...(holders.get(b.hash) ?? []), device]);
    }
  return holders;
}

/** Counts each book once: for a device nothing holds back, else for the
 *  one seen last. Most books first. */
export function assignWaiting(
  holders: Map<string, string[]>,
  infos: Map<string, HolderInfo>,
): WaitingOn[] {
  const counts = new Map<string, number>();
  for (const devices of holders.values()) {
    const device =
      devices.find((d) => !infos.get(d)?.uploads?.hold) ?? devices[0];
    counts.set(device, (counts.get(device) ?? 0) + 1);
  }
  const unknown: HolderInfo = { kind: null, name: null, uploads: null };
  return [...counts]
    .map(([d, books]) => ({ ...(infos.get(d) ?? unknown), books }))
    .sort((a, b) => b.books - a.books);
}
