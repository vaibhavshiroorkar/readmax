import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import { logFailure } from "../util/log";
import { isAndroid } from "./platform";

/** While a book is open on Android: keep the screen on when `keepAwake`
 *  is set, and take the volume keys to turn pages when `volumeKeys` is.
 *  Leaving the book gives both back. Does nothing on a PC. */
export function useReaderMode(
  open: boolean,
  { keepAwake, volumeKeys }: { keepAwake: boolean; volumeKeys: boolean },
  onVolumeKey: (next: boolean) => void,
) {
  const latest = useRef(onVolumeKey);
  useEffect(() => {
    latest.current = onVolumeKey;
  });

  useEffect(() => {
    if (!isAndroid) return;
    const takeKeys = open && volumeKeys;
    setMode(open && keepAwake, takeKeys);
    if (!takeKeys) return () => setMode(false, false);
    const listener = addPluginListener<{ next: boolean }>(
      "library",
      "volumeKey",
      (e) => latest.current(e.next),
    ).catch((e: unknown) => {
      logFailure("VOLUME_KEYS_FAILED", e);
      return null;
    });
    return () => {
      setMode(false, false);
      void listener.then((l) =>
        l
          ?.unregister()
          .catch((e: unknown) => logFailure("VOLUME_KEYS_OFF_FAILED", e)),
      );
    };
  }, [open, keepAwake, volumeKeys]);
}

function setMode(keepAwake: boolean, volumeKeys: boolean) {
  invoke("plugin:library|set_reader_mode", {
    args: { keepAwake, volumeKeys },
  }).catch((e: unknown) => logFailure("READER_MODE_FAILED", e));
}
