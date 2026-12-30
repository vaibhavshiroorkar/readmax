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

/** The browser's Back button does the same on the web. */
const browserBack =
  platform === "web" ? new LayerHistory(() => stack.press()) : null;

/** While `open`, Android's back button calls `onBack` (newest layer first).
 *  `page`: a whole page, closed after everything open in it. */
export function useBackLayer(
  open: boolean,
  onBack: () => void,
  { page = false }: { page?: boolean } = {},
) {
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!open) return;
    const remove = stack.push(() => latest.current(), page);
    browserBack?.opened();
    return () => {
      remove();
      browserBack?.closed();
    };
  }, [open, page]);
}
