// Reader settings. They are per device (a phone and a PC want different fonts and
// margins), so they live in localStorage and are not synced.

import { REFRESH_CHOICES, type RefreshEvery } from "../engine/eink";
import { settingsChanged } from "../../sync/signals";

export type Flow = "paginated" | "scrolled";
export type ThemeName = "light" | "sepia" | "dark" | "black" | "contrast";
export type LightTheme = "light" | "sepia" | "contrast";
export type DarkTheme = "dark" | "black";
/** One theme for the system's light mode and one for its dark mode. A type,
 *  not an interface, so that sync can carry it as JSON. */
export type SystemTheme = { on: boolean; light: LightTheme; dark: DarkTheme };
export type BuiltInFont =
  "garamond" | "literata" | "publisher" | "serif" | "sans";
/** A built-in font, or a family the user added, as "user:Bookerly". */
export type FontChoice = BuiltInFont | `user:${string}`;

const USER_FONT = "user:";

/** The family of a font the user added, or null for a built-in one. */
export function userFamily(font: FontChoice): string | null {
  return font.startsWith(USER_FONT) ? font.slice(USER_FONT.length) : null;
}

function parseFont(value: unknown): FontChoice {
  if (
    typeof value === "string" &&
    value.length > USER_FONT.length &&
    value.startsWith(USER_FONT)
  )
    return value as FontChoice;
  return pick(value, CHOICES.font, DEFAULT_SETTINGS.font);
}
export type PageFit = "fit-page" | "fit-width";
/** "book" leaves the book's own CSS in charge. */
export type Indent = "book" | "none" | "indent";
export type ParagraphSpacing = "book" | "none" | "small" | "large";
export type FontWeight = 400 | 500 | 600;
/** sides: left back, right forward. forward: both sides forward, for one
 *  hand. off: a tap anywhere shows or hides the bars. */
export type TapZones = "sides" | "forward" | "off";

/** auto: two columns when the page is wider than one may be. */
export type Columns = "auto" | "one" | "two";

/** auto: as the phone turns. */
export type Orientation = "auto" | "portrait" | "landscape";

export interface ReaderSettings {
  flow: Flow;
  theme: ThemeName;
  /** Null until the user first asks for it. Sync leaves null out: an update
   *  must not send "off" over a choice made on another device. */
  systemTheme: SystemTheme | null;
  font: FontChoice;
  /** Percent of the book's own size. */
  fontSize: number;
  lineHeight: number;
  /** Side margin, as a percent of the page width. */
  margin: number;
  /** Widest a text column may get, in CSS pixels. */
  maxWidth: number;
  /** Text columns side by side, on a wide page in Pages. */
  columns: Columns;
  justify: boolean;
  hyphenate: boolean;
  indent: Indent;
  paragraphSpacing: ParagraphSpacing;
  /** Extra space, in hundredths of an em. 0 keeps the book's. */
  wordSpacing: number;
  letterSpacing: number;
  fontWeight: FontWeight;
  /** PDF and comic pages only. */
  pageFit: PageFit;
  /** PDF pages turn dark with a dark theme. Photos turn over too, so it is
   *  the reader's choice. */
  darkPages: boolean;
  /** Android: volume down turns to the next page, volume up back. */
  volumeKeys: boolean;
  /** An e-ink screen: no motion, and a black flash every `refreshEvery`
   *  page turns to clear ghosting. */
  eink: boolean;
  refreshEvery: RefreshEvery;
  /** Pages slide when turned (off on e-ink and with reduced motion anyway). */
  animate: boolean;
  tapZones: TapZones;
  /** Android: the screen stays on while a book is open. */
  keepAwake: boolean;
  /** Android: how the screen is held while a book is open. */
  orientation: Orientation;
  /** What the line under the page shows while the bars are hidden. */
  statusChapter: boolean;
  statusTimeLeft: boolean;
  statusProgress: boolean;
  statusClock: boolean;
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  flow: "paginated",
  theme: "light",
  systemTheme: null,
  font: "garamond",
  fontSize: 100,
  lineHeight: 1.5,
  margin: 6,
  maxWidth: 720,
  columns: "auto",
  justify: true,
  hyphenate: true,
  indent: "book",
  paragraphSpacing: "book",
  wordSpacing: 0,
  letterSpacing: 0,
  fontWeight: 400,
  pageFit: "fit-page",
  darkPages: false,
  volumeKeys: true,
  eink: false,
  refreshEvery: 10,
  animate: true,
  tapZones: "sides",
  keepAwake: true,
  orientation: "auto",
  statusChapter: true,
  statusTimeLeft: true,
  statusProgress: true,
  statusClock: false,
};

type NumericKey =
  | "fontSize"
  | "lineHeight"
  | "margin"
  | "maxWidth"
  | "wordSpacing"
  | "letterSpacing";

/** min, max and step for each number setting. */
export const RANGES: Record<NumericKey, [number, number, number]> = {
  fontSize: [70, 300, 10],
  lineHeight: [1, 2.4, 0.1],
  margin: [0, 20, 1],
  maxWidth: [400, 1400, 40],
  wordSpacing: [0, 50, 5],
  letterSpacing: [0, 10, 1],
};

const CHOICES = {
  flow: ["paginated", "scrolled"],
  theme: ["light", "sepia", "dark", "black", "contrast"],
  lightTheme: ["light", "sepia", "contrast"],
  darkTheme: ["dark", "black"],
  font: ["garamond", "literata", "publisher", "serif", "sans"],
  pageFit: ["fit-page", "fit-width"],
  indent: ["book", "none", "indent"],
  paragraphSpacing: ["book", "none", "small", "large"],
  tapZones: ["sides", "forward", "off"],
  orientation: ["auto", "portrait", "landscape"],
  columns: ["auto", "one", "two"],
} as const;

const FONT_WEIGHTS: readonly FontWeight[] = [400, 500, 600];

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

const STORAGE_KEY = "readmax.readerSettings.v2";
/** 0.4 settings. Their font was "publisher" by default, not by choice. */
const OLD_STORAGE_KEY = "readmax.readerSettings.v1";

function pick<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function clampNumber(value: unknown, key: NumericKey): number {
  const [min, max] = RANGES[key];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : DEFAULT_SETTINGS[key];
}

function parseSystemTheme(value: unknown): SystemTheme | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  return {
    on: bool(v.on, false),
    light: pick(v.light, CHOICES.lightTheme, "light"),
    dark: pick(v.dark, CHOICES.darkTheme, "dark"),
  };
}

/** Turns stored data into valid settings. Bad or missing fields get defaults. */
export function parseSettings(raw: unknown): ReaderSettings {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<
    string,
    unknown
  >;
  const d = DEFAULT_SETTINGS;
  const justify = bool(r.justify, d.justify);
  return {
    flow: pick(r.flow, CHOICES.flow, d.flow),
    theme: pick(r.theme, CHOICES.theme, d.theme),
    systemTheme: parseSystemTheme(r.systemTheme),
    font: parseFont(r.font),
    fontSize: clampNumber(r.fontSize, "fontSize"),
    lineHeight: clampNumber(r.lineHeight, "lineHeight"),
    margin: clampNumber(r.margin, "margin"),
    maxWidth: clampNumber(r.maxWidth, "maxWidth"),
    columns: pick(r.columns, CHOICES.columns, d.columns),
    justify,
    // Before 0.4.11, justified text was hyphenated and left-aligned was not.
    hyphenate: bool(r.hyphenate, justify),
    indent: pick(r.indent, CHOICES.indent, d.indent),
    paragraphSpacing: pick(
      r.paragraphSpacing,
      CHOICES.paragraphSpacing,
      d.paragraphSpacing,
    ),
    wordSpacing: clampNumber(r.wordSpacing, "wordSpacing"),
    letterSpacing: clampNumber(r.letterSpacing, "letterSpacing"),
    fontWeight: FONT_WEIGHTS.includes(r.fontWeight as FontWeight)
      ? (r.fontWeight as FontWeight)
      : d.fontWeight,
    pageFit: pick(r.pageFit, CHOICES.pageFit, d.pageFit),
    darkPages: bool(r.darkPages, d.darkPages),
    volumeKeys: bool(r.volumeKeys, d.volumeKeys),
    eink: bool(r.eink, d.eink),
    refreshEvery: REFRESH_CHOICES.includes(r.refreshEvery as RefreshEvery)
      ? (r.refreshEvery as RefreshEvery)
      : d.refreshEvery,
    animate: bool(r.animate, d.animate),
    tapZones: pick(r.tapZones, CHOICES.tapZones, d.tapZones),
    keepAwake: bool(r.keepAwake, d.keepAwake),
    orientation: pick(r.orientation, CHOICES.orientation, d.orientation),
    statusChapter: bool(r.statusChapter, d.statusChapter),
    statusTimeLeft: bool(r.statusTimeLeft, d.statusTimeLeft),
    statusProgress: bool(r.statusProgress, d.statusProgress),
    statusClock: bool(r.statusClock, d.statusClock),
  };
}

export function loadSettings(storage: Storage = localStorage): ReaderSettings {
  const text = storage.getItem(STORAGE_KEY);
  if (text !== null) return parseStored(text);
  const old = storage.getItem(OLD_STORAGE_KEY);
  if (old === null) return DEFAULT_SETTINGS;
  const s = parseStored(old);
  return s.font === "publisher" ? { ...s, font: DEFAULT_SETTINGS.font } : s;
}

function parseStored(text: string): ReaderSettings {
  try {
    return parseSettings(JSON.parse(text));
  } catch (error) {
    console.warn("Reader settings were not valid JSON; using defaults.", error);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(
  settings: ReaderSettings,
  storage: Storage = localStorage,
): void {
  const text = JSON.stringify(settings);
  if (storage.getItem(STORAGE_KEY) === text) return;
  storage.setItem(STORAGE_KEY, text);
  settingsChanged();
}
