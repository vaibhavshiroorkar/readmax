import { invoke } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { logFailure } from "../util/log";
import { isAndroid } from "./platform";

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
