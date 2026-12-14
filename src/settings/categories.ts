// The Settings page's categories, in the order the list shows them.
import type { IconName } from "../ui/Icon";

export type SettingsCategory =
  | "account"
  | "folders"
  | "text"
  | "colours"
  | "pages"
  | "screen"
  | "window"
  | "share"
  | "about";

export interface CategoryInfo {
  id: SettingsCategory;
  label: string;
  hint: string;
  icon: IconName;
  /** Shown only on a PC. */
  desktopOnly?: boolean;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  {
    id: "account",
    label: "Account",
    hint: "Sign in with Google for sync",
    icon: "person",
  },
  {
    id: "folders",
    label: "Folders and rules",
    hint: "Watched folders, what to leave out",
    icon: "folder",
  },
  {
    id: "text",
    label: "Text",
    hint: "Font, size, spacing, paragraphs",
    icon: "text",
  },
  {
    id: "colours",
    label: "Colours",
    hint: "Book themes, e-ink, the app's look",
    icon: "theme",
  },
  {
    id: "pages",
    label: "Pages and taps",
    hint: "Page turns, tap zones, PDF fit",
    icon: "layout",
  },
  {
    id: "screen",
    label: "Reading screen",
    hint: "Status line, clock, screen on",
    icon: "screen",
  },
  {
    id: "window",
    label: "Window",
    hint: "What the close button does",
    icon: "window",
    desktopOnly: true,
  },
  {
    id: "share",
    label: "Share my library",
    hint: "Read your PC's books on your phone",
    icon: "globe",
    desktopOnly: true,
  },
  { id: "about", label: "About", hint: "Version and licences", icon: "info" },
];

export function categoryLabel(id: SettingsCategory): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? "Settings";
}
