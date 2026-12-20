// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { BookSyncStatus } from "../sync/books/bookSync";
import { progressText, sizeText, waitingText } from "./BookSyncControls";

const idle: BookSyncStatus = {
  on: true,
  running: false,
  action: null,
  done: 0,
  total: 0,
  waitingForUpload: 0,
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
    expect(waitingText({ ...idle, waitingForUpload: 2 })).toEqual([
      "2 books waiting for another device to upload.",
    ]);
  });
});
