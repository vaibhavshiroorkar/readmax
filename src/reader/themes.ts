import type { ThemeName } from "./settings";

export interface Theme {
  /** Page background. */
  bg: string;
  /** Body text. */
  fg: string;
  link: string;
  /** Bars and panels drawn over the page. */
  panel: string;
  border: string;
  /** Overrides the book's own colors. Off for light, so publisher colors stay. */
  forceColors: boolean;
}

export const THEMES: Record<ThemeName, Theme> = {
  light: {
    bg: "#fbfbf8",
    fg: "#1d1d1b",
    link: "#1a5fb4",
    panel: "#f0efea",
    border: "#d6d4cc",
    forceColors: false,
  },
  sepia: {
    bg: "#f4ecd8",
    fg: "#3b2f20",
    link: "#7a4a12",
    panel: "#eadfc4",
    border: "#cdbd98",
    forceColors: true,
  },
  dark: {
    bg: "#121212",
    fg: "#dcdcd6",
    link: "#8ab4f8",
    panel: "#1e1e1e",
    border: "#3a3a3a",
    forceColors: true,
  },
};
