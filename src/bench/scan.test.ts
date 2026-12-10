import { describe, expect, it } from "vitest";
import { buildScanReport, roundOrder, type ScanRun } from "./scan";

describe("roundOrder", () => {
  it("alternates which method runs first", () => {
    expect(roundOrder(0)[0]).toBe("documentFile");
    expect(roundOrder(1)[0]).toBe("documentsContract");
    expect(roundOrder(2)[0]).toBe("documentFile");
  });
});

describe("buildScanReport", () => {
  it("summarizes each method separately", () => {
    const run = (method: ScanRun["method"], elapsedMs: number): ScanRun => ({
      method,
      elapsedMs,
      round: 0,
      files: 500,
      folders: 60,
    });
    const report = buildScanReport([
      run("documentFile", 900),
      run("documentsContract", 40),
      run("documentFile", 700),
      run("documentsContract", 60),
    ]);
    expect(report.byMethod.documentFile?.median).toBe(700);
    expect(report.byMethod.documentsContract?.max).toBe(60);
    expect(report.runs).toHaveLength(4);
  });
});
