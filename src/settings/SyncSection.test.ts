// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { BookSyncStatus } from "../sync/books/bookSync";
import { statusLines, type PlacesStatus } from "./SyncSection";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const places = (p: Partial<PlacesStatus> = {}): PlacesStatus => ({
  on: true,
  running: false,
  lastSynced: NOW - 2 * 60_000,
  ...p,
});
const books = (b: Partial<BookSyncStatus> = {}) =>
  ({
    on: true,
    running: false,
    lastSynced: NOW - 5 * 60_000,
    action: null,
    done: 0,
    total: 0,
    ...b,
  }) as BookSyncStatus;
const info = { books: 312, bytes: 1.2 * 1024 ** 3, free: 9e11 };

// The user (2026-12-21) on Account > Sync: "remove junk text and
// unnecessary bloat". One short line says how sync stands.
describe("the Sync status line", () => {
  it("gives the last sync and what is in Drive in one line", () => {
    expect(statusLines(places(), books(), info, NOW)).toEqual([
      "Synced 2 minutes ago - 312 books, 1.2 GB in Drive",
    ]);
  });

  // On the user's PC Books was off under Advanced, and the phone's books
  // never arrived. The off state has to show on the page.
  it("says plainly when books do not sync on this device", () => {
    expect(statusLines(places(), books({ on: false }), info, NOW)).toEqual([
      "Synced 2 minutes ago",
      "Books are not synced on this device.",
    ]);
  });

  it("shows the copy in progress while it runs", () => {
    const running = books({
      running: true,
      action: "uploading",
      done: 3,
      total: 10,
    });
    expect(statusLines(places(), running, info, NOW)).toEqual([
      "Copying books to Drive: 3 of 10",
    ]);
  });

  it("says nothing when sync is off: the switch says it", () => {
    expect(
      statusLines(places({ on: false }), books({ on: false }), info, NOW),
    ).toEqual([]);
  });

  it("names a device that never synced", () => {
    expect(
      statusLines(
        places({ lastSynced: null }),
        books({ lastSynced: null }),
        null,
        NOW,
      ),
    ).toEqual(["Not synced yet"]);
  });
});
