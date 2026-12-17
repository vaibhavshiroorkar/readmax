// Pure helpers for publish.ts: release notes and the Tauri updater manifest.

/** Where releases and update files live. The app reads its update files
 *  from this repo's latest release (tauri.conf.json, ApkUpdater.kt). */
export const RELEASE_REPO = "vaibhavshiroorkar/readmax";

/** The public repo that held releases while the source was private. Only
 *  the bridge release goes there, so that copies installed before it find
 *  the version that moves them to RELEASE_REPO. */
export const OLD_RELEASE_REPO = "vaibhavshiroorkar/readmax-releases";

export function parseTag(tag: string): string {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
  if (!match) throw new Error(`Expected a tag like v1.2.3, got "${tag}"`);
  return match[1];
}

/** The body of the "## X.Y.Z (date)" section of CHANGELOG.md. */
export function changelogSection(changelog: string, version: string): string {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `));
  if (start < 0) throw new Error(`CHANGELOG.md has no "## ${version}" section`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith("## "));
  const body = (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
  if (!body) throw new Error(`CHANGELOG.md section ${version} is empty`);
  return body;
}

export function assetUrl(
  tag: string,
  file: string,
  repo: string = RELEASE_REPO,
): string {
  return `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(file)}`;
}

/**
 * latest.json in the format the Tauri updater reads. The signature is the
 * text of the .sig file that `tauri build` writes next to the installer.
 */
export function buildManifest(args: {
  version: string;
  notes: string;
  pubDate: Date;
  windows: { url: string; signature: string };
}) {
  return {
    version: args.version,
    notes: args.notes,
    pub_date: args.pubDate.toISOString(),
    platforms: {
      "windows-x86_64": {
        signature: args.windows.signature.trim(),
        url: args.windows.url,
      },
    },
  };
}

/**
 * android.json: what the Android app reads to find a newer APK (see
 * src/update/apk.ts). Kept apart from latest.json so the Tauri updater on
 * Windows never sees an Android entry.
 */
export function buildApkManifest(args: {
  version: string;
  notes: string;
  url: string;
}) {
  return { version: args.version, notes: args.notes, url: args.url };
}
