// The book theme that follows the device's light or dark mode, between two
// themes the user picked. `theme` stays the one theme for every other case:
// older versions read it from sync, and turning this off goes back to it.
import { THEMES } from "./themes";
import type { ReaderSettings, SystemTheme, ThemeName } from "./settings";

/** Shown on each side for someone who never chose one. */
const FIRST: SystemTheme = { on: true, light: "light", dark: "dark" };

/** The theme on the page now. */
export function themeNow(
  { theme, systemTheme }: Pick<ReaderSettings, "theme" | "systemTheme">,
  systemDark: boolean,
): ThemeName {
  if (!systemTheme?.on) return theme;
  return systemDark ? systemTheme.dark : systemTheme.light;
}

/** Turns following on or off. The first time, the present theme takes its
 *  own side, so nothing changes on a device already in that mode. */
export function followSystem(s: ReaderSettings, on: boolean): ReaderSettings {
  const side = THEMES[s.theme].dark ? "dark" : "light";
  const picks = s.systemTheme ?? { ...FIRST, [side]: s.theme };
  return { ...s, systemTheme: { ...picks, on } };
}
