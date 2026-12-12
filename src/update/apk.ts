// Android updates from inside the app. Each release publishes android.json
// next to the APK. The Kotlin side fetches it from a fixed address,
// downloads the APK and hands it to Android's installer. Android installs
// an update only when it is signed with the same key as the app already
// installed, so a swapped file cannot replace Readmax.
import { addPluginListener, invoke } from "@tauri-apps/api/core";

export interface ApkRelease {
  version: string;
  notes: string;
  url: string;
}

/** Kotlin refuses any other link too; this check gives a clear message
 *  before the download starts. */
const RELEASE_PREFIX =
  "https://github.com/vaibhavshiroorkar/readmax-releases/releases/download/";

const VERSION = /^\d+\.\d+\.\d+$/;

export function parseApkRelease(text: string): ApkRelease {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const { version, notes, url } = raw;
  if (typeof version !== "string" || !VERSION.test(version))
    throw new Error(`android.json has no valid version: ${String(version)}`);
  if (
    typeof url !== "string" ||
    !url.startsWith(RELEASE_PREFIX) ||
    !url.endsWith(".apk")
  )
    throw new Error(
      `android.json link is not a Readmax release: ${String(url)}`,
    );
  return { version, notes: typeof notes === "string" ? notes : "", url };
}

/** True when `candidate` is a later x.y.z than `current`. */
export function isNewer(candidate: string, current: string): boolean {
  const a = candidate.split(".").map(Number);
  const b = current.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** The newer release, or null when this one is the latest. */
export async function checkApk(current: string): Promise<ApkRelease | null> {
  const { json } = await invoke<{ json: string }>(
    "plugin:library|check_apk_update",
  );
  const release = parseApkRelease(json);
  return isNewer(release.version, current) ? release : null;
}

/** "needsPermission": Android's "Install unknown apps" screen opened, and
 *  the user has to allow Readmax there first. */
export type InstallStart = "installing" | "needsPermission";

export async function installApk(
  url: string,
  onPercent: (percent: number) => void,
): Promise<InstallStart> {
  const listener = await addPluginListener<{ percent: number }>(
    "library",
    "apkProgress",
    (e) => onPercent(e.percent),
  );
  try {
    const { status } = await invoke<{ status: InstallStart }>(
      "plugin:library|install_apk",
      { args: { url } },
    );
    return status;
  } finally {
    await listener.unregister();
  }
}
