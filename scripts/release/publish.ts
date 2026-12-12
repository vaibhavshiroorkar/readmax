// Publish a tagged release: download the signed files that the Release
// workflow built, write latest.json, and create the release in the public
// readmax-releases repo. Uses the local gh login.
//
//   npm run release:publish -- v0.3.1
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  RELEASES_REPO,
  assetUrl,
  buildApkManifest,
  buildManifest,
  changelogSection,
  parseTag,
} from "./manifest.ts";

function gh(args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" });
}

function findOne(dir: string, suffix: string): string {
  const hits = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
    (f) => f.endsWith(suffix),
  );
  if (hits.length !== 1)
    throw new Error(`Expected one *${suffix} in ${dir}, found ${hits.length}`);
  return join(dir, hits[0]);
}

function main(tag: string) {
  const version = parseTag(tag);
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  if (pkg.version !== version)
    throw new Error(`package.json is ${pkg.version}, tag is ${tag}`);
  const notes = changelogSection(
    readFileSync("docs/CHANGELOG.md", "utf8"),
    version,
  );

  const runs = JSON.parse(
    gh([
      "run",
      "list",
      "--workflow",
      "release.yml",
      "--branch",
      tag,
      "--json",
      "databaseId,status,conclusion",
      "--limit",
      "5",
    ]),
  ) as { databaseId: number; status: string; conclusion: string }[];
  const run = runs[0];
  if (!run) throw new Error(`No Release workflow run for ${tag}`);
  if (run.conclusion !== "success")
    throw new Error(
      `Release run ${run.databaseId} is ${run.status}/${run.conclusion}`,
    );

  const dir = mkdtempSync(join(tmpdir(), `readmax-${tag}-`));
  gh(["run", "download", String(run.databaseId), "--dir", dir]);
  const installer = findOne(dir, "-setup.exe");
  const signature = readFileSync(findOne(dir, "-setup.exe.sig"), "utf8");
  const apk = findOne(dir, ".apk");

  const installerName = installer.split(/[\\/]/).pop()!;
  const manifest = buildManifest({
    version,
    notes,
    pubDate: new Date(),
    windows: { url: assetUrl(tag, installerName), signature },
  });
  const manifestPath = join(dir, "latest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  const apkName = apk.split(/[\\/]/).pop()!;
  const apkManifestPath = join(dir, "android.json");
  writeFileSync(
    apkManifestPath,
    JSON.stringify(
      buildApkManifest({ version, notes, url: assetUrl(tag, apkName) }),
      null,
      2,
    ) + "\n",
    "utf8",
  );
  const notesPath = join(dir, "notes.md");
  writeFileSync(notesPath, notes + "\n", "utf8");

  gh([
    "release",
    "create",
    tag,
    "--repo",
    RELEASES_REPO,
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
    `Published ${tag} to https://github.com/${RELEASES_REPO}/releases/tag/${tag}`,
  );
}

main(process.argv[2] ?? "");
