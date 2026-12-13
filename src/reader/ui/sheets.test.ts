import { describe, expect, it } from "vitest";
import { nearestSpacing } from "./ReaderSheets";

describe("nearestSpacing", () => {
  it("marks the preset closest to a line height set in 0.4", () => {
    expect(nearestSpacing(1.5)).toBe(1.5);
    expect(nearestSpacing(1.0)).toBe(1.3);
    expect(nearestSpacing(1.7)).toBe(1.8);
    expect(nearestSpacing(2.4)).toBe(1.8);
  });
});
