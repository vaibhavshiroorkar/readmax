// Creates a GitHub Release with the installer, the APK and the two update
// files the app reads. Shared by publish.ts (CI) and bridge.ts (once, by
// hand). gh takes its login from GH_TOKEN in CI, the local login otherwise.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
  assetUrl,
  buildApkManifest,
  buildManifest,
  changelogSection,
  parseTag,
} from "./manifest.ts";

export function gh(args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" });
}

/** The one file under `dir` whose name ends in `suffix`. */
export function findOne(dir: string, suffix: string): string {
  const hits = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (f) => f.endsWith(suffix),
  );
  if (hits.length !== 1)
    throw new Error(`Expected one *${suffix} in ${dir}, found ${hits.length}`);
  return join(dir, hits[0]);
}

function writeJson(path: string, value: unknown) {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", "utf8");
}

/** The tag's version, after checking that package.json agrees. */
export function checkedVersion(tag: string): string {
  const version = parseTag(tag);
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  if (pkg.version !== version)
    throw new Error(`package.json is ${pkg.version}, tag is ${tag}`);
  return version;
}

export function createRelease(args: {
  tag: string;
  repo: string;
  installer: string;
  /** Text of the .sig file that `tauri build` writes next to the installer. */
  signature: string;
  apk: string;
}) {
  const { tag, repo, installer, signature, apk } = args;
  const version = checkedVersion(tag);
  const notes = changelogSection(
    readFileSync("docs/CHANGELOG.md", "utf8"),
    version,
  );

  // Each repo's update files link to that repo's own copies: the Android
  // app accepts an APK link from exactly one repo.
  const dir = mkdtempSync(join(tmpdir(), `readmax-${tag}-manifests-`));
  const manifestPath = join(dir, "latest.json");
  writeJson(
    manifestPath,
    buildManifest({
      version,
      notes,
      pubDate: new Date(),
      windows: { url: assetUrl(tag, basename(installer), repo), signature },
    }),
  );
  const apkManifestPath = join(dir, "android.json");
  writeJson(
    apkManifestPath,
    buildApkManifest({
      version,
      notes,
      url: assetUrl(tag, basename(apk), repo),
    }),
  );
  const notesPath = join(dir, "notes.md");
  writeFileSync(notesPath, notes + "\n", "utf8");

  gh([
    "release",
    "create",
    tag,
    "--repo",
    repo,
    "--title",
    `Readmax ${version}`,
    "--notes-file",
    notesPath,
    installer,
    apk,
    manifestPath,
    apkManifestPath,
  ]);
  console.log(
    `Published ${tag} to https://github.com/${repo}/releases/tag/${tag}`,
  );
}
