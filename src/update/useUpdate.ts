// Self-update. On start the app asks the releases repo for the newest
// version. Windows: the Tauri updater reads latest.json and checks its
// signature against the public key in tauri.conf.json before installing.
// Android: android.json and the APK, handed to Android's installer (apk.ts).
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { useEffect, useState } from "react";
import { logFailure } from "../util/log";
import { checkApk, installApk } from "./apk";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "available"; version: string; install: Installer }
  | { kind: "installing"; percent: number | null }
  /** Android: allow "Install unknown apps" for Readmax, then try again. */
  | { kind: "permission"; version: string; install: Installer }
  /** Android: the system installer has the update now. */
  | { kind: "handedOff"; version: string }
  | { kind: "failed"; message: string };

type Installer = (setState: (s: UpdateState) => void) => Promise<void>;

export type UpdateChannel = "desktop" | "android" | null;

/** Dev builds skip the check: they would offer to replace themselves with
 *  the last release. */
export function updateChannel(
  userAgent = navigator.userAgent,
  dev = import.meta.env.DEV,
): UpdateChannel {
  if (dev) return null;
  return /Android/i.test(userAgent) ? "android" : "desktop";
}

async function findDesktop(): Promise<UpdateState | null> {
  const update = await check();
  if (!update) return null;
  return {
    kind: "available",
    version: update.version,
    install: async (setState) => {
      let total = 0;
      let done = 0;
      setState({ kind: "installing", percent: null });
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
    },
  };
}

async function findAndroid(current: string): Promise<UpdateState | null> {
  const release = await checkApk(current);
  if (!release) return null;
  const install: Installer = async (setState) => {
    setState({ kind: "installing", percent: null });
    const status = await installApk(release.url, (percent) =>
      setState({ kind: "installing", percent }),
    );
    setState(
      status === "needsPermission"
        ? { kind: "permission", version: release.version, install }
        : { kind: "handedOff", version: release.version },
    );
  };
  return { kind: "available", version: release.version, install };
}

export function useUpdate() {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    const channel = updateChannel();
    getVersion()
      .then((current) => {
        setVersion(current);
        if (!channel) return null;
        return channel === "android" ? findAndroid(current) : findDesktop();
      })
      .then((found) => {
        if (found) setState(found);
      })
      // Offline is normal for a reader: a failed check is logged, not shown.
      .catch((e: unknown) => logFailure("UPDATE_CHECK_FAILED", e));
  }, []);

  async function install() {
    if (state.kind !== "available" && state.kind !== "permission") return;
    try {
      await state.install(setState);
    } catch (e) {
      setState({ kind: "failed", message: logFailure("UPDATE_FAILED", e) });
    }
  }

  return { state, version, install };
}
