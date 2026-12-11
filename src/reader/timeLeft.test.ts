import { describe, expect, it } from "vitest";
import { formatTimeLeft } from "./timeLeft";

describe("formatTimeLeft", () => {
  it("rounds up, and never says zero", () => {
    expect(formatTimeLeft(2.2)).toBe("3 min left");
    expect(formatTimeLeft(0)).toBe("1 min left");
  });

  it("switches to hours past an hour", () => {
    expect(formatTimeLeft(60)).toBe("1 h left");
    expect(formatTimeLeft(95)).toBe("1 h 35 min left");
  });

  it("says nothing without an estimate", () => {
    expect(formatTimeLeft(undefined)).toBeNull();
    expect(formatTimeLeft(Number.NaN)).toBeNull();
  });
});
