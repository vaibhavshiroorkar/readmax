// Self-update. On start the app asks the releases repo for the newest
// version. Windows: the Tauri updater reads latest.json and checks its
// signature against the public key in tauri.conf.json before installing.
// Android: android.json and the APK, handed to Android's installer (apk.ts).
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { useEffect, useState } from "react";
import { can } from "../platform/abilities";
import { logFailure } from "../util/log";
import { checkApk, installApk } from "./apk";

export type UpdateState =
  | { kind: "idle" }
  /** A check the user asked for, from About. */
  | { kind: "checking" }
  /** The newest release is this one. */
  | { kind: "current" }
  /** Dev builds do not update themselves. */
  | { kind: "off" }
  | { kind: "available"; version: string; install: Installer }
  | { kind: "installing"; version: string; percent: number | null }
  /** Android: allow "Install unknown apps" for Readmax, then try again. */
  | { kind: "permission"; version: string; install: Installer }
  /** Android: the system installer has the update now. */
  | { kind: "handedOff"; version: string }
  | { kind: "failed"; during: "check" | "install"; message: string };

type Installer = (setState: (s: UpdateState) => void) => Promise<void>;

export type UpdateChannel = "desktop" | "android" | null;

/** Dev builds skip the check: they would offer to replace themselves with
 *  the last release. A browser gets the newest version with a reload. */
export function updateChannel(
  userAgent = navigator.userAgent,
  dev = import.meta.env.DEV,
): UpdateChannel {
  if (dev || !can.updater) return null;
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
      const version = update.version;
      setState({ kind: "installing", version, percent: null });
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          done += event.data.chunkLength;
          if (total > 0)
            setState({
              kind: "installing",
              version,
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
    const { version } = release;
    setState({ kind: "installing", version, percent: null });
    const status = await installApk(release.url, (percent) =>
      setState({ kind: "installing", version, percent }),
    );
    setState(
      status === "needsPermission"
        ? { kind: "permission", version: release.version, install }
        : { kind: "handedOff", version: release.version },
    );
  };
  return { kind: "available", version: release.version, install };
}

const DISMISSED_KEY = "readmax.update.dismissed";
const CHECKED_KEY = "readmax.update.checkedAt";

/** When a check last got an answer, start-up checks included. */
export function loadCheckedAt(): number | null {
  const n = Number(localStorage.getItem(CHECKED_KEY));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function saveCheckedAt(): number {
  const now = Date.now();
  localStorage.setItem(CHECKED_KEY, String(now));
  return now;
}

function versionOf(state: UpdateState): string | null {
  return "version" in state ? state.version : null;
}

/** A version the user dismissed stays out of the snackbar; a newer one shows. */
export function hiddenFor(state: UpdateState, dismissed: string | null) {
  const version = versionOf(state);
  return version !== null && version === dismissed;
}

/** The newest release's state; "current" when this is it. */
async function find(): Promise<{ version: string; found: UpdateState }> {
  const channel = updateChannel();
  const current = await getVersion();
  if (!channel) return { version: current, found: { kind: "off" } };
  const found =
    channel === "android" ? await findAndroid(current) : await findDesktop();
  return { version: current, found: found ?? { kind: "current" } };
}

export function useUpdate() {
  const [state, setState] = useState<UpdateState>({ kind: "idle" });
  const [version, setVersion] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [checkedAt, setCheckedAt] = useState(loadCheckedAt);

  useEffect(() => {
    find()
      .then(({ version, found }) => {
        setVersion(version);
        if (found.kind !== "off") setCheckedAt(saveCheckedAt());
        setHidden(hiddenFor(found, localStorage.getItem(DISMISSED_KEY)));
        setState(found);
      })
      // Offline is normal for a reader: a failed check is logged, not shown.
      // About still needs the version.
      .catch((e: unknown) => {
        logFailure("UPDATE_CHECK_FAILED", e);
        getVersion().then(setVersion, (v: unknown) =>
          logFailure("VERSION read failed", v),
        );
      });
  }, []);

  /** The user asked, so the answer shows, in About and in the snackbar. */
  async function check() {
    if (state.kind === "installing") return;
    setState({ kind: "checking" });
    setHidden(false);
    try {
      const { version, found } = await find();
      setVersion(version);
      if (found.kind !== "off") setCheckedAt(saveCheckedAt());
      setState(found);
    } catch (e) {
      setState({
        kind: "failed",
        during: "check",
        message: logFailure("UPDATE_CHECK_FAILED", e),
      });
    }
  }

  async function install() {
    if (state.kind !== "available" && state.kind !== "permission") return;
    setHidden(false);
    try {
      await state.install(setState);
    } catch (e) {
      setState({
        kind: "failed",
        during: "install",
        message: logFailure("UPDATE_FAILED", e),
      });
    }
  }

  /** Hides the banner; the version stays dismissed after a restart. */
  function dismiss() {
    setHidden(true);
    const v = versionOf(state);
    if (v) localStorage.setItem(DISMISSED_KEY, v);
  }

  return { state, version, checkedAt, hidden, check, install, dismiss };
}

export type Updates = ReturnType<typeof useUpdate>;
