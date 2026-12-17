// Two signals between sync and the rest of the app, as window events so the
// modules that change settings need not import the sync engine (which
// imports them back, through prefs.ts).

const LOCAL = "readmax:settings-changed";
const SYNCED = "readmax:settings-synced";

/** A synced setting or the library's groups or tags changed here. */
export function settingsChanged(): void {
  // Unit tests of the storage modules run without a window.
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(LOCAL));
}

export function onSettingsChanged(listener: () => void): () => void {
  window.addEventListener(LOCAL, listener);
  return () => window.removeEventListener(LOCAL, listener);
}

/** Another device changed these keys here (src/sync/prefs.ts and
 *  src/sync/library.ts name them). Screens holding a copy read it again. */
export function announceSynced(keys: string[]): void {
  window.dispatchEvent(new CustomEvent<string[]>(SYNCED, { detail: keys }));
}

export function onSettingsSynced(
  listener: (keys: string[]) => void,
): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<string[]>).detail);
  window.addEventListener(SYNCED, handler);
  return () => window.removeEventListener(SYNCED, handler);
}

/** True when any key starts with one of the prefixes. */
export const touches = (keys: string[], ...prefixes: string[]) =>
  keys.some((k) => prefixes.some((p) => k.startsWith(p)));
