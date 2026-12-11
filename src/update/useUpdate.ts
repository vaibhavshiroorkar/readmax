// Desktop self-update. On start the app asks the releases repo for latest.json;
// the Tauri updater checks its signature against the public key in
// tauri.conf.json before installing anything.
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useEffect, useState } from "react";
import { logFailure } from "../util/log";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "available"; version: string; update: Update }
  | { kind: "installing"; percent: number | null }
  | { kind: "failed"; message: string };

/**
 * Dev builds and Android skip the check: dev would offer to replace itself with
 * the last release, and Android updates through Obtainium instead.
 */
export function updatesSupported(
  userAgent = navigator.userAgent,
  dev = import.meta.env.DEV,
): boolean {
  return !dev && !/Android/i.test(userAgent);
}

export function useUpdate() {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch((e: unknown) => logFailure("VERSION_FAILED", e));
    if (!updatesSupported()) return;
    check()
      .then((update) => {
        if (update)
          setState({ kind: "available", version: update.version, update });
      })
      .catch((e: unknown) =>
        setState({
          kind: "failed",
          message: logFailure("UPDATE_CHECK_FAILED", e),
        }),
      );
  }, []);

  async function install() {
    if (state.kind !== "available") return;
    const { update } = state;
    let total = 0;
    let done = 0;
    setState({ kind: "installing", percent: null });
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          done += event.data.chunkLength;
          if (total > 0)
            setState({
              kind: "installing",
              percent: Math.round((done / total) * 100),
            });
        }
      });
      // On Windows the installer closes the app itself; this covers the rest.
      await relaunch();
    } catch (e) {
      setState({ kind: "failed", message: logFailure("UPDATE_FAILED", e) });
    }
  }

  return { state, version, install };
}
