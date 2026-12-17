// The Release workflow's last step: publish the signed files its build jobs
// made as a GitHub Release in this repo, with latest.json and android.json.
//
//   node scripts/release/publish.ts v0.4.36 <folder with the build artifacts>
import { readFileSync } from "node:fs";
import { createRelease, findOne } from "./create-release.ts";
import { RELEASE_REPO } from "./manifest.ts";

function main(tag: string, dir: string) {
  if (!dir) throw new Error("Usage: publish.ts <tag> <artifacts folder>");
  createRelease({
    tag,
    repo: RELEASE_REPO,
    installer: findOne(dir, "-setup.exe"),
    signature: readFileSync(findOne(dir, "-setup.exe.sig"), "utf8"),
    apk: findOne(dir, ".apk"),
  });
}

main(process.argv[2] ?? "", process.argv[3] ?? "");
