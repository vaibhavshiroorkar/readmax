import type { CSSProperties } from "react";

/** The eight row colours, from 1. All light enough for dark letters, on a
 *  light and on a dark page. */
const COLOURS = [
  "#f0938a",
  "#f3b778",
  "#ecd67e",
  "#a9d294",
  "#93c1e6",
  "#bdaaea",
  "#eda8cb",
  "#c5c7cb",
];

/** What the sheet of a row calls them, for screen readers. */
export const COLOUR_NAMES = [
  "Red",
  "Orange",
  "Yellow",
  "Green",
  "Blue",
  "Purple",
  "Pink",
  "Grey",
];

/** A row's colour for tiers.css. One this version does not know is grey. */
export const tierColour = (n: number) =>
  ({ "--tier": COLOURS[n - 1] ?? COLOURS[7] }) as CSSProperties;
