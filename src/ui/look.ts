// The app's own look: light, dark, or the system's. Books have their own
// themes (reader/settings/themes.ts); this is the library, Settings and sheets. The
// choice lives in localStorage and sync carries it to the other devices
// (src/sync/prefs.ts). CSS reads `data-look` on <html>.
import { useSyncExternalStore } from "react";
import { settingsChanged } from "../sync/signals";

export type Look = "system" | "light" | "dark";
export const LOOKS: readonly Look[] = ["system", "light", "dark"];

export const LOOK_KEY = "readmax.look";
const SYSTEM_DARK = "(prefers-color-scheme: dark)";

export function parseLook(value: unknown): Look {
  return LOOKS.includes(value as Look) ? (value as Look) : "system";
}

export function isDark(look: Look, systemDark: boolean): boolean {
  return look === "system" ? systemDark : look === "dark";
}

interface State {
  look: Look;
  dark: boolean;
}

let state: State = { look: "system", dark: false };
const listeners = new Set<() => void>();

function update(look: Look) {
  const dark = isDark(look, window.matchMedia(SYSTEM_DARK).matches);
  state = { look, dark };
  document.documentElement.dataset.look = dark ? "dark" : "light";
  for (const listener of listeners) listener();
}

/** Once, before the first paint, so the page never flashes the other look. */
export function initLook(): void {
  update(parseLook(localStorage.getItem(LOOK_KEY)));
  window
    .matchMedia(SYSTEM_DARK)
    .addEventListener("change", () => update(state.look));
}

export function setLook(look: Look): void {
  localStorage.setItem(LOOK_KEY, look);
  update(look);
  settingsChanged();
}

/** After sync wrote another device's choice. */
export function reloadLook(): void {
  update(parseLook(localStorage.getItem(LOOK_KEY)));
}

export function useLook(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
