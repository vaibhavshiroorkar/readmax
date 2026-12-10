import { describe, expect, it } from "vitest";
import { percentile, summarize } from "./stats";

describe("percentile", () => {
  it("uses nearest rank", () => {
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(sorted, 50)).toBe(5);
    expect(percentile(sorted, 95)).toBe(10);
    expect(percentile(sorted, 0)).toBe(1);
  });

  it("refuses an empty list", () => {
    expect(() => percentile([], 50)).toThrow();
  });
});

describe("summarize", () => {
  it("returns null for no samples", () => {
    expect(summarize([])).toBeNull();
  });

  it("sorts before summarizing and leaves the input alone", () => {
    const input = [30, 10, 20];
    expect(summarize(input)).toEqual({
      count: 3,
      min: 10,
      median: 20,
      p95: 30,
      max: 30,
      mean: 20,
    });
    expect(input).toEqual([30, 10, 20]);
  });
});
