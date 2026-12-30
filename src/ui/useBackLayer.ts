import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { useEffect, useLayoutEffect, useRef } from "react";
import { logFailure } from "../util/log";
import { platform } from "../platform/abilities";
import { LayerHistory } from "../web/history";
import { createBackStack } from "./back";
import { isAndroid } from "./platform";

let listener: Promise<PluginListener> | null = null;

const stack = createBackStack((active) => {
  if (!isAndroid) return;
  if (active) {
    listener = onBackButtonPress(() => stack.press());
    listener.catch((e: unknown) => logFailure("BACK_LISTEN_FAILED", e));
  } else if (listener) {
    listener
      .then((l) => l.unregister())
      .catch((e: unknown) => logFailure("BACK_UNLISTEN_FAILED", e));
    listener = null;
  }
});

/** The browser's Back button does the same in a browser. */
const browserBack =
  platform === "web" ? new LayerHistory(() => stack.press()) : null;

/** While `open`, Android's back button calls `onBack` (newest layer first).
 *  `page`: a whole page, closed after everything open in it. `steps`: how
 *  many presses close it, for a page with levels. */
export function useBackLayer(
  open: boolean,
  onBack: () => void,
  { page = false, steps = 1 }: { page?: boolean; steps?: number } = {},
) {
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!open) return;
    return stack.push(() => latest.current(), page);
  }, [open, page]);
  useEffect(() => {
    if (!open || !browserBack) return;
    browserBack.opened(steps);
    return () => browserBack.closed(steps);
  }, [open, steps]);
}
