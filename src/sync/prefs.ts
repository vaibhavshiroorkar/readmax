// The settings sync carries, read from and written to localStorage as
// registers (registers.ts). What fits the screen or the hardware, like text
// size and tap zones, stays per device: the user, 2026-12-17, "i dont think
// users will carry like font size the same for pc and mobile".
import { readCatalogs, writeCatalogs, type Source } from "../catalog/sources";
import { loadSites, saveSites, type Site } from "../internet/sites";
import { loadKept, saveKept } from "../library/kept";
import {
  ORDER_KEY,
  PROGRESS_KEY,
  SECTION_KEY,
  SORT_KEY,
} from "../library/ui/useLibraryView";
import {
  loadSettings,
  parseSettings,
  saveSettings,
  type ReaderSettings,
} from "../reader/settings/settings";
import { LOOK_KEY } from "../ui/look";
import type { Changes, Json, Snapshot } from "./registers";

type Store = Pick<Storage, "getItem" | "setItem">;

/** Reader settings that are a matter of taste, so they sync. */
export const TASTE = [
  "theme",
  "systemTheme",
  "font",
  "fontWeight",
  "lineHeight",
  "justify",
  "hyphenate",
  "indent",
  "paragraphSpacing",
  "wordSpacing",
  "letterSpacing",
  "statusChapter",
  "statusTimeLeft",
  "statusProgress",
  "statusClock",
] as const satisfies readonly (keyof ReaderSettings)[];

const READER = "reader.";
const ORDER = "library.order.";
const CATALOG = "catalog.added.";
const HIDDEN = "catalog.hidden.";
const SITE = "site.";
const KEPT = "library.kept.";
/** Plain strings kept under their own localStorage key. */
const STRINGS: Record<string, string> = {
  look: LOOK_KEY,
  "library.sort": SORT_KEY,
  "library.sectionBy": SECTION_KEY,
  "library.showProgress": PROGRESS_KEY,
};

function readOrders(store: Store): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(store.getItem(ORDER_KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, string[]>)
      : {};
  } catch {
    return {};
  }
}

/** Every synced setting this device holds now. */
export function prefsSnapshot(store: Storage): Snapshot {
  const snap: Snapshot = {};
  const reader = loadSettings(store);
  for (const key of TASTE) {
    const value = reader[key];
    if (value !== null) snap[READER + key] = value;
  }
  for (const [key, storageKey] of Object.entries(STRINGS)) {
    const value = store.getItem(storageKey);
    if (value !== null) snap[key] = value;
  }
  for (const [scope, order] of Object.entries(readOrders(store)))
    snap[ORDER + scope] = order;
  const catalogs = readCatalogs(store);
  for (const s of catalogs.added) snap[CATALOG + s.id] = { ...s } as Json;
  for (const id of catalogs.hidden) snap[HIDDEN + id] = true;
  for (const s of loadSites(store)) snap[SITE + s.id] = { ...s };
  for (const key of loadKept(store)) snap[KEPT + key] = true;
  return snap;
}

/** The keys prefs.ts owns; the rest belong to the library (Rust). */
export function isPrefKey(key: string): boolean {
  return (
    key.startsWith(READER) ||
    key in STRINGS ||
    key.startsWith(ORDER) ||
    key.startsWith(CATALOG) ||
    key.startsWith(HIDDEN) ||
    key.startsWith(SITE) ||
    key.startsWith(KEPT)
  );
}

/** A choice each device always has some value for, unlike a site or a
 *  catalog the user added. */
export function isPlainSetting(key: string): boolean {
  return key.startsWith(READER) || key in STRINGS || key.startsWith(ORDER);
}

/** Puts a list in step with the changes for keys under `prefix`: removed
 *  items leave, changed ones update in place, new ones go at the end. */
function patchList<T extends { id: string }>(
  list: T[],
  prefix: string,
  c: Changes,
): T[] {
  const gone = new Set(
    c.remove
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length)),
  );
  const incoming = new Map(
    Object.entries(c.set)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k.slice(prefix.length), v as unknown as T]),
  );
  const kept = list
    .filter((item) => !gone.has(item.id))
    .map((item) => incoming.get(item.id) ?? item);
  const have = new Set(kept.map((item) => item.id));
  const added = [...incoming.entries()]
    .filter(([id]) => !have.has(id))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, item]) => item);
  return [...kept, ...added];
}

const touches = (c: Changes, prefix: string) =>
  [...Object.keys(c.set), ...c.remove].some((k) => k.startsWith(prefix));

/** Writes what other devices changed. Returns the keys it wrote. */
export function applyPrefs(store: Storage, c: Changes): string[] {
  const done = [...Object.keys(c.set), ...c.remove].filter(isPrefKey);
  if (touches(c, READER)) {
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(c.set))
      if (k.startsWith(READER)) patch[k.slice(READER.length)] = v;
    // Back to the default: the other device reset its settings.
    for (const k of c.remove)
      if (k.startsWith(READER)) patch[k.slice(READER.length)] = undefined;
    // parseSettings drops a value this version does not allow.
    saveSettings(parseSettings({ ...loadSettings(store), ...patch }), store);
  }
  for (const [key, storageKey] of Object.entries(STRINGS)) {
    const v = c.set[key];
    if (typeof v === "string") store.setItem(storageKey, v);
    else if (c.remove.includes(key)) store.removeItem(storageKey);
  }
  if (touches(c, ORDER)) {
    const orders = readOrders(store);
    for (const k of c.remove)
      if (k.startsWith(ORDER)) delete orders[k.slice(ORDER.length)];
    for (const [k, v] of Object.entries(c.set))
      if (k.startsWith(ORDER) && Array.isArray(v))
        orders[k.slice(ORDER.length)] = v as string[];
    store.setItem(ORDER_KEY, JSON.stringify(orders));
  }
  if (touches(c, CATALOG) || touches(c, HIDDEN)) {
    const saved = readCatalogs(store);
    const hidden = new Set(saved.hidden);
    for (const k of c.remove)
      if (k.startsWith(HIDDEN)) hidden.delete(k.slice(HIDDEN.length));
    for (const k of Object.keys(c.set))
      if (k.startsWith(HIDDEN)) hidden.add(k.slice(HIDDEN.length));
    writeCatalogs(store, {
      added: patchList<Source>(saved.added, CATALOG, c),
      hidden: [...hidden],
    });
  }
  if (touches(c, KEPT)) {
    const kept = new Set(loadKept(store));
    for (const k of c.remove)
      if (k.startsWith(KEPT)) kept.delete(k.slice(KEPT.length));
    for (const k of Object.keys(c.set))
      if (k.startsWith(KEPT)) kept.add(k.slice(KEPT.length));
    saveKept(kept, store);
  }
  if (touches(c, SITE))
    saveSites(store, patchList<Site>(loadSites(store), SITE, c));
  return done;
}
