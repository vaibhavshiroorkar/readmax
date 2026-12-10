import { describe, expect, it } from "vitest";
import { buildReport, type Environment } from "./report";

const env: Environment = {
  userAgent: "test",
  viewport: { width: 800, height: 600 },
  devicePixelRatio: 1,
  cpuCores: 4,
  frameMs: 16.7,
};

describe("buildReport", () => {
  it("splits turns that stay in a section from turns that change section", () => {
    const samples = [
      { layoutMs: 4, paintMs: 10, sectionChanged: false },
      { layoutMs: 5, paintMs: 12, sectionChanged: false },
      { layoutMs: 40, paintMs: 90, sectionChanged: true },
    ];
    const report = buildReport(
      250,
      samples,
      env,
      new Date("2026-12-11T00:00:00Z"),
    );
    expect(report.openMs).toBe(250);
    expect(report.takenAt).toBe("2026-12-11T00:00:00.000Z");
    expect(report.turns.paint.all?.count).toBe(3);
    expect(report.turns.paint.withinSection?.max).toBe(12);
    expect(report.turns.paint.sectionChange?.median).toBe(90);
    expect(report.turns.layout.withinSection?.max).toBe(5);
    expect(report.turns.layout.sectionChange?.median).toBe(40);
  });

  it("reports null summaries when there are no samples", () => {
    const report = buildReport(0, [], env);
    expect(report.turns.paint.all).toBeNull();
    expect(report.turns.layout.sectionChange).toBeNull();
  });
});
