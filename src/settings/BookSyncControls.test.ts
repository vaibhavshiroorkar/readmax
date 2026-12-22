// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { BookSyncStatus } from "../sync/books/bookSync";
import type { UploadHold } from "../sync/devices";
import { progressText, sizeText, waitingText } from "./BookSyncControls";

const idle: BookSyncStatus = {
  on: true,
  running: false,
  action: null,
  done: 0,
  total: 0,
  waitingForUpload: 0,
  waitingOn: [],
  waitingForWifi: 0,
  waitingForSpace: 0,
  driveFull: 0,
  lastSynced: null,
  error: null,
};

describe("book sync texts", () => {
  it("sizes read like a file manager's", () => {
    expect(sizeText(4.2 * 1024 ** 3)).toBe("4.2 GB");
    expect(sizeText(310 * 1024 ** 2)).toBe("310 MB");
    expect(sizeText(12 * 1024)).toBe("12 KB");
  });

  it("says what a run is moving", () => {
    expect(
      progressText(
        { ...idle, running: true, action: "uploading", done: 3, total: 40 },
        0,
      ),
    ).toBe("Copying books to Drive: 3 of 40");
    expect(progressText(idle, 0)).toBe("Books not synced yet.");
  });

  it("names each reason books wait", () => {
    expect(waitingText({ ...idle, waitingForWifi: 1, driveFull: 5 })).toEqual([
      "1 book waits for Wi-Fi.",
      "5 books not copied: your Google Drive is almost full.",
    ]);
    expect(waitingText(idle)).toEqual([]);
  });

  it("says which device has the books, and what it waits for", () => {
    const phone = { kind: "android", name: "Pixel 8", books: 10 } as const;
    const say = (w: BookSyncStatus["waitingOn"][number], onAndroid = false) =>
      waitingText({ ...idle, waitingForUpload: 1, waitingOn: [w] }, onAndroid);
    const hold = (hold: UploadHold | null, background = false) => ({
      hold,
      background,
    });
    // An older Readmax there: it does not say what holds its uploads.
    expect(say({ ...phone, uploads: null })).toEqual([
      "10 books are on your phone (Pixel 8). It uploads them on Wi-Fi with Readmax open.",
    ]);
    expect(say({ ...phone, uploads: hold("wifi", true) })).toEqual([
      "10 books are on your phone (Pixel 8). It uploads them on Wi-Fi, even with Readmax closed.",
    ]);
    expect(say({ ...phone, uploads: hold(null, true) })).toEqual([
      "10 books are on your phone (Pixel 8). It uploads them by itself, even with Readmax closed.",
    ]);
    expect(say({ ...phone, books: 1, uploads: hold(null) }, true)).toEqual([
      "1 book is on your other phone (Pixel 8). It uploads the book when Readmax is open there.",
    ]);
    expect(say({ ...phone, uploads: hold("driveFull") })).toEqual([
      "10 books are on your phone (Pixel 8). It cannot upload them: your Google Drive is almost full.",
    ]);
    expect(say({ ...phone, uploads: hold("off") })).toEqual([
      "10 books are on your phone (Pixel 8). Book sync is off there. Turn it on there to upload them.",
    ]);
    expect(say({ ...phone, uploads: hold("error") })).toEqual([
      "10 books are on your phone (Pixel 8). Its last upload failed. Open Readmax there to see why.",
    ]);
    expect(say({ kind: null, name: null, books: 2, uploads: null })).toEqual([
      "2 books are on another device. It uploads them when Readmax is open there.",
    ]);
    expect(
      say({ kind: "windows", name: null, books: 2, uploads: null }),
    ).toEqual([
      "2 books are on your other PC. It uploads them when Readmax is open there.",
    ]);
  });
});
