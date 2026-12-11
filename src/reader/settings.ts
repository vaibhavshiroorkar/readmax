// Reader settings. They are per device (a phone and a PC want different fonts and
// margins), so they live in localStorage and are not synced.

import { REFRESH_CHOICES, type RefreshEvery } from "./eink";

export type Flow = "paginated" | "scrolled";
export type ThemeName = "light" | "sepia" | "dark" | "black" | "contrast";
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

export interface ReaderSettings {
  flow: Flow;
  theme: ThemeName;
  font: FontChoice;
  /** Percent of the book's own size. */
  fontSize: number;
  lineHeight: number;
  /** Side margin, as a percent of the page width. */
  margin: number;
  /** Widest a text column may get, in CSS pixels. */
  maxWidth: number;
  justify: boolean;
  /** PDF and comic pages only. */
  pageFit: PageFit;
  /** Android: volume down turns to the next page, volume up back. */
  volumeKeys: boolean;
  /** An e-ink screen: no motion, and a black flash every `refreshEvery`
   *  page turns to clear ghosting. */
  eink: boolean;
  refreshEvery: RefreshEvery;
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  flow: "paginated",
  theme: "light",
  font: "garamond",
  fontSize: 100,
  lineHeight: 1.5,
  margin: 6,
  maxWidth: 720,
  justify: true,
  pageFit: "fit-page",
  volumeKeys: true,
  eink: false,
  refreshEvery: 10,
};

type NumericKey = "fontSize" | "lineHeight" | "margin" | "maxWidth";

/** min, max and step for each number setting. */
export const RANGES: Record<NumericKey, [number, number, number]> = {
  fontSize: [70, 200, 10],
  lineHeight: [1, 2.4, 0.1],
  margin: [0, 20, 1],
  maxWidth: [400, 1400, 40],
};

const CHOICES = {
  flow: ["paginated", "scrolled"],
  theme: ["light", "sepia", "dark", "black", "contrast"],
  font: ["garamond", "literata", "publisher", "serif", "sans"],
  pageFit: ["fit-page", "fit-width"],
} as const;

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

/** Turns stored data into valid settings. Bad or missing fields get defaults. */
export function parseSettings(raw: unknown): ReaderSettings {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<
    string,
    unknown
  >;
  const d = DEFAULT_SETTINGS;
  return {
    flow: pick(r.flow, CHOICES.flow, d.flow),
    theme: pick(r.theme, CHOICES.theme, d.theme),
    font: parseFont(r.font),
    fontSize: clampNumber(r.fontSize, "fontSize"),
    lineHeight: clampNumber(r.lineHeight, "lineHeight"),
    margin: clampNumber(r.margin, "margin"),
    maxWidth: clampNumber(r.maxWidth, "maxWidth"),
    justify: typeof r.justify === "boolean" ? r.justify : d.justify,
    pageFit: pick(r.pageFit, CHOICES.pageFit, d.pageFit),
    volumeKeys: typeof r.volumeKeys === "boolean" ? r.volumeKeys : d.volumeKeys,
    eink: typeof r.eink === "boolean" ? r.eink : d.eink,
    refreshEvery: REFRESH_CHOICES.includes(r.refreshEvery as RefreshEvery)
      ? (r.refreshEvery as RefreshEvery)
      : d.refreshEvery,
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
  storage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
