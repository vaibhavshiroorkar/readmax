import { describe, expect, it } from "vitest";
import { isDark, parseLook } from "./look";

describe("look", () => {
  it("follows the system unless a look is picked", () => {
    expect(isDark("system", true)).toBe(true);
    expect(isDark("system", false)).toBe(false);
    expect(isDark("light", true)).toBe(false);
    expect(isDark("dark", false)).toBe(true);
  });

  it("falls back to the system for unknown values", () => {
    expect(parseLook("dark")).toBe("dark");
    expect(parseLook(null)).toBe("system");
    expect(parseLook("purple")).toBe("system");
  });
});
