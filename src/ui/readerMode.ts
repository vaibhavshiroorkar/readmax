import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import type { ReaderSettings } from "../reader/settings/settings";
import { logFailure } from "../util/log";
import { isAndroid } from "./platform";

type Mode = Pick<ReaderSettings, "keepAwake" | "volumeKeys" | "orientation">;

const RELEASED: Mode = {
  keepAwake: false,
  volumeKeys: false,
  orientation: "auto",
};

/** While a book is open on Android: keep the screen on when `keepAwake`
 *  is set, take the volume keys to turn pages when `volumeKeys` is, and hold
 *  the screen's orientation. Leaving the book gives all of it back. Does
 *  nothing on a PC. */
export function useReaderMode(
  open: boolean,
  { keepAwake, volumeKeys, orientation }: Mode,
  onVolumeKey: (next: boolean) => void,
) {
  const latest = useRef(onVolumeKey);
  useEffect(() => {
    latest.current = onVolumeKey;
  });

  useEffect(() => {
    if (!isAndroid) return;
    setMode(open ? { keepAwake, volumeKeys, orientation } : RELEASED);
  }, [open, keepAwake, volumeKeys, orientation]);

  // Apart from the effect above: releasing between two settings would turn
  // the screen back and forth.
  useEffect(() => {
    if (!isAndroid) return;
    return () => setMode(RELEASED);
  }, []);

  useEffect(() => {
    if (!isAndroid || !open || !volumeKeys) return;
    const listener = addPluginListener<{ next: boolean }>(
      "library",
      "volumeKey",
      (e) => latest.current(e.next),
    ).catch((e: unknown) => {
      logFailure("VOLUME_KEYS_FAILED", e);
      return null;
    });
    return () => {
      void listener.then((l) =>
        l
          ?.unregister()
          .catch((e: unknown) => logFailure("VOLUME_KEYS_OFF_FAILED", e)),
      );
    };
  }, [open, volumeKeys]);
}

function setMode(args: Mode) {
  invoke("plugin:library|set_reader_mode", { args }).catch((e: unknown) =>
    logFailure("READER_MODE_FAILED", e),
  );
}
