import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { logFailure } from "../util/log";

const isAndroid = navigator.userAgent.includes("Android");

/** Colors Android's status and navigation bars to match the page under them.
 *  `light` means a light page, so the bar icons turn dark. A screen that is
 *  covered passes `enabled` false, and colors them again when uncovered. */
export function useSystemBars(color: string, light: boolean, enabled = true) {
  useEffect(() => {
    if (!isAndroid || !enabled) return;
    invoke("plugin:library|set_bars", { args: { color, light } }).catch(
      (e: unknown) => logFailure("SET_BARS_FAILED", e),
    );
  }, [color, light, enabled]);
}

/** Follows the system's dark mode setting. */
export function usePrefersDark(): boolean {
  const query = "(prefers-color-scheme: dark)";
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setDark(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, []);
  return dark;
}
