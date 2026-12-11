import { describe, expect, it } from "vitest";
import {
  describeReason,
  describeReport,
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
