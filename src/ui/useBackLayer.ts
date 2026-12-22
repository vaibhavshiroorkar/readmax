import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { useEffect, useLayoutEffect, useRef } from "react";
import { logFailure } from "../util/log";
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
    return stack.push(() => latest.current(), page);
  }, [open, page]);
}
