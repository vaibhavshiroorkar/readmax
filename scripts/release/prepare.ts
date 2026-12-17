// Prepare a release in one step: bump every version file, stamp the
// changelog, commit and tag. Pushing stays a separate step, since it is
// outward facing; the Release workflow then builds and publishes.
//
//   npm run release:prepare -- 0.4.15
import { execFileSync, execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import {
  bumpCargo,
  bumpJson,
  bumpReadme,
  checkVersion,
  stampChangelog,
} from "./bump.ts";

const run = (cmd: string, args: string[], cwd = ".") =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

function edit(path: string, change: (text: string) => string) {
  writeFileSync(path, change(readFileSync(path, "utf8")), "utf8");
}

function main(version: string) {
  checkVersion(version);
  if (run("git", ["status", "--porcelain", "--untracked-files=no"]).trim())
    throw new Error(
      "Tracked files have changes: commit or set them aside first",
    );
  const from = (
    JSON.parse(readFileSync("package.json", "utf8")) as { version: string }
  ).version;
  // Local date, not UTC: a release made after midnight here is dated today.
  const date = new Date().toLocaleDateString("en-CA");

  edit("package.json", (t) => bumpJson(t, version));
  edit("src-tauri/tauri.conf.json", (t) => bumpJson(t, version));
  edit("src-tauri/Cargo.toml", (t) => bumpCargo(t, version));
  edit("README.md", (t) => bumpReadme(t, from, version));
  edit("docs/CHANGELOG.md", (t) => stampChangelog(t, version, date));
  // npm is a .cmd file on Windows, which Node runs only through a shell.
  execSync("npm install --package-lock-only --ignore-scripts", {
    stdio: ["ignore", "ignore", "inherit"],
  });
  run("cargo", ["update", "-p", "readmax", "--offline"], "src-tauri");

  const files = [
    "package.json",
    "package-lock.json",
    "src-tauri/tauri.conf.json",
    "src-tauri/Cargo.toml",
    "src-tauri/Cargo.lock",
    "README.md",
    "docs/CHANGELOG.md",
  ];
  const title = process.argv[3] ?? "";
  const message = `Release ${version}${title ? `: ${title}` : ""}`;
  run("git", ["commit", "-q", "-m", message, "--", ...files]);
  run("git", ["tag", "-a", `v${version}`, "-m", message]);
  console.log(
    `Committed and tagged v${version}. Next:\n  git push origin HEAD:main v${version}`,
  );
  console.log(
    "The Release workflow then builds and publishes the GitHub Release.",
  );
}

main(process.argv[2] ?? "");
