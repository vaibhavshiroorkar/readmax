// The Settings page's categories, in the order the list shows them: the
// reading pages first, then the library and the app.
import { can, type Abilities } from "../platform/abilities";
import type { IconName } from "../ui/Icon";

export type SettingsCategory =
  | "account"
  | "text"
  | "colours"
  | "pages"
  | "folders"
  | "problems"
  | "window"
  | "share"
  | "about";

export interface CategoryInfo {
  id: SettingsCategory;
  label: string;
  hint: string;
  icon: IconName;
  group: "reading" | "app";
  /** Shown only on a PC. */
  desktopOnly?: boolean;
  /** Shown only where Readmax can do this. */
  needs?: keyof Abilities;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  {
    id: "account",
    label: "Account",
    hint: "Sign in with Google for sync",
    icon: "person",
    group: "app",
    needs: "signIn",
  },
  {
    id: "text",
    label: "Text",
    hint: "Font, size, spacing",
    icon: "text",
    group: "reading",
  },
  {
    id: "colours",
    label: "Colours",
    hint: "Themes, e-ink, app look",
    icon: "theme",
    group: "reading",
  },
  {
    id: "pages",
    label: "Pages",
    hint: "Turns, taps, status line",
    icon: "layout",
    group: "reading",
  },
  {
    id: "folders",
    label: "Folders",
    hint: "Watched folders, what to skip",
    icon: "folder",
    group: "app",
    needs: "folders",
  },
  {
    id: "problems",
    label: "Library problems",
    hint: "Missing files, duplicates",
    icon: "missing",
    group: "app",
  },
  {
    id: "window",
    label: "Window",
    hint: "Close button",
    icon: "window",
    group: "app",
    needs: "closeToTray",
    desktopOnly: true,
  },
  {
    id: "share",
    label: "Share my library",
    hint: "Read PC books on your phone",
    icon: "globe",
    group: "app",
    needs: "share",
    desktopOnly: true,
  },
  {
    id: "about",
    label: "About",
    hint: "Version and licences",
    icon: "info",
    group: "app",
  },
];

/** The list's rows: Account has its own entry in the side menu. */
export function listedCategories(
  android: boolean,
  able: Abilities = can,
): CategoryInfo[] {
  return CATEGORIES.filter(
    (c) =>
      c.id !== "account" &&
      !(c.desktopOnly && android) &&
      (!c.needs || able[c.needs]),
  );
}

export function categoryLabel(id: SettingsCategory): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? "Settings";
}
