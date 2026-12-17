// One-time step for the bridge release: copy a release that the Release
// workflow published in readmax into the old readmax-releases repo. Copies
// installed before the bridge read their update files there; the bridge
// version itself reads them from readmax. See DECISIONS.md, 2026-12-17.
// Uses the local gh login, which can write to both repos.
//
//   npm run release:bridge -- v0.4.36
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRelease, findOne, gh } from "./create-release.ts";
import { OLD_RELEASE_REPO, RELEASE_REPO } from "./manifest.ts";

function main(tag: string) {
  const dir = mkdtempSync(join(tmpdir(), `readmax-${tag}-bridge-`));
  gh([
    "release",
    "download",
    tag,
    "--repo",
    RELEASE_REPO,
    "--dir",
    dir,
    "--pattern",
    "*-setup.exe",
    "--pattern",
    "*.apk",
    "--pattern",
    "latest.json",
  ]);

  // The signature covers the installer's bytes, not its address, so the
  // one in readmax's latest.json is valid for the copy as well.
  const latest = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8")) as {
    platforms: { "windows-x86_64": { signature: string } };
  };
  createRelease({
    tag,
    repo: OLD_RELEASE_REPO,
    installer: findOne(dir, "-setup.exe"),
    signature: latest.platforms["windows-x86_64"].signature,
    apk: findOne(dir, ".apk"),
  });
}

main(process.argv[2] ?? "");
