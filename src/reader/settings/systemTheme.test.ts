// "Like the system": the book theme follows the device's light or dark mode.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";
import { followSystem, themeNow } from "./systemTheme";

const mine = { ...DEFAULT_SETTINGS, theme: "sepia" } as const;

describe("the theme shown now", () => {
  it("is the one theme, whatever the system does, until asked to follow", () => {
    expect(themeNow(mine, false)).toBe("sepia");
    expect(themeNow(mine, true)).toBe("sepia");
  });

  it("follows the system between the two picks", () => {
    const s = {
      ...mine,
      systemTheme: { on: true, light: "contrast", dark: "black" },
    } as const;
    expect(themeNow(s, false)).toBe("contrast");
    expect(themeNow(s, true)).toBe("black");
  });
});

describe("followSystem", () => {
  it("starts from the present theme", () => {
    expect(followSystem(mine, true).systemTheme).toEqual({
      on: true,
      light: "sepia",
      dark: "dark",
    });
    expect(followSystem({ ...mine, theme: "black" }, true).systemTheme).toEqual(
      { on: true, light: "light", dark: "black" },
    );
  });

  it("turned off, goes back to the one theme and remembers the picks", () => {
    const picks = { on: true, light: "contrast", dark: "black" } as const;
    const off = followSystem({ ...mine, systemTheme: picks }, false);
    expect(themeNow(off, true)).toBe("sepia");
    expect(followSystem(off, true).systemTheme).toEqual(picks);
  });
});

describe("stored settings", () => {
  it("keep the present theme for someone who never chose to follow", () => {
    const s = parseSettings({ theme: "dark" });
    expect(s.systemTheme).toBeNull();
    expect(themeNow(s, false)).toBe("dark");
  });

  it("drop a theme from the wrong side", () => {
    expect(
      parseSettings({ systemTheme: { on: true, light: "black", dark: "neon" } })
        .systemTheme,
    ).toEqual({ on: true, light: "light", dark: "dark" });
    expect(parseSettings({ systemTheme: "yes" }).systemTheme).toBeNull();
  });
});
