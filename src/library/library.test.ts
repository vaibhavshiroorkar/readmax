import { describe, expect, it } from "vitest";
import {
  describeReason,
  describeReport,
  displayPath,
  formatCounts,
  scanError,
} from "./library";

describe("describeReason", () => {
  const reason = {
    kind: "ignoreFile",
    pattern: "drafts/",
    file: "C:\\Books\\Comics\\.readmaxignore",
  } as const;

  it("names an ignore file relative to the folder being added", () => {
    expect(describeReason(reason, "C:\\Books")).toBe(
      '"drafts/" in Comics\\.readmaxignore',
    );
  });

  it("keeps the full path when the file is outside that folder", () => {
    expect(describeReason(reason, "D:\\Other")).toBe(
      '"drafts/" in C:\\Books\\Comics\\.readmaxignore',
    );
  });
});

describe("displayPath", () => {
  it("shows a book kept by a browser by its name", () => {
    expect(displayPath("browser:/Emma (2).epub")).toBe("Emma (2).epub");
  });

  const tree =
    "content://com.android.externalstorage.documents/tree/primary%3ABooks";

  it("shows an Android folder as its place in storage", () => {
    expect(displayPath(tree)).toBe("Books");
    expect(
      displayPath(`${tree}/document/primary%3ABooks%2FSci%20Fi%2FDune.epub`),
    ).toBe("Books/Sci Fi/Dune.epub");
  });

  it("names the SD card when the book is on one", () => {
    expect(displayPath("1234-ABCD:Books/Dune.epub")).toBe(
      "SD card 1234-ABCD/Books/Dune.epub",
    );
  });

  it("leaves Windows paths alone", () => {
    expect(displayPath("C:\\Books\\Dune.epub")).toBe("C:\\Books\\Dune.epub");
  });

  it("finds an Android ignore file relative to the folder being added", () => {
    const r = {
      kind: "ignoreFile",
      pattern: "drafts/",
      file: "primary:Books/Comics/.readmaxignore",
    } as const;
    expect(describeReason(r, tree)).toBe('"drafts/" in Comics/.readmaxignore');
  });
});

describe("formatCounts", () => {
  it("lists the biggest format first", () => {
    expect(formatCounts({ pdf: 2, epub: 6, cbz: 3 })).toBe(
      "6 EPUB, 3 CBZ, 2 PDF",
    );
  });
});

describe("scanError", () => {
  it("clears an earlier failure once a scan succeeds", () => {
    expect(scanError({ folderId: 1, report: null, error: "disk gone" })).toBe(
      "Scan failed: disk gone",
    );
    expect(scanError({ folderId: 1, report: null, error: null })).toBeNull();
  });
});

describe("describeReport", () => {
  const report = {
    folderId: 1,
    added: 0,
    updated: 0,
    unchanged: 9,
    missing: 0,
    skippedPages: 0,
    problems: [],
  };

  it("says when nothing changed", () => {
    expect(describeReport(report)).toBe("No changes");
  });

  it("uses the singular for one short PDF", () => {
    expect(describeReport({ ...report, added: 2, skippedPages: 1 })).toBe(
      "2 added, 1 short PDF left out",
    );
    expect(describeReport({ ...report, skippedPages: 3 })).toBe(
      "3 short PDFs left out",
    );
  });
});
