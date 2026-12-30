// Builds the library for browsers: src-tauri/web as WebAssembly, and the
// JavaScript beside it, in src/web/pkg/ (not in git).
//   node scripts/assets/build-core.ts           build it
//   node scripts/assets/build-core.ts --check   clippy for the browser only
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const TARGET = "wasm32-unknown-unknown";
const root = path.join(import.meta.dirname, "..", "..");
const manifest = path.join(root, "src-tauri", "Cargo.toml");
const target =
  process.env.CARGO_TARGET_DIR ?? path.join(root, "src-tauri", "target");

/** SQLite is C. The Android NDK that the APK needs anyway has a clang that
 *  makes WebAssembly, and GitHub's runners have one too. */
function compiler(): Record<string, string> {
  const ndks = path.join(process.env.LOCALAPPDATA ?? "", "Android/Sdk/ndk");
  const home =
    process.env.NDK_HOME ??
    process.env.ANDROID_NDK_LATEST_HOME ??
    (existsSync(ndks)
      ? path.join(
          ndks,
          readdirSync(ndks)
            .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
            .at(-1) ?? "",
        )
      : null);
  if (!home || !existsSync(home))
    throw new Error("No Android NDK found. Set NDK_HOME.");
  const windows = process.platform === "win32";
  const bin = path.join(
    home,
    "toolchains/llvm/prebuilt",
    windows ? "windows-x86_64" : "linux-x86_64",
    "bin",
  );
  const exe = windows ? ".exe" : "";
  return {
    CC_wasm32_unknown_unknown: path.join(bin, `clang${exe}`),
    AR_wasm32_unknown_unknown: path.join(bin, `llvm-ar${exe}`),
  };
}

const env = { ...process.env, ...compiler() };

function cargo(...args: string[]) {
  const [command, ...rest] = args;
  execFileSync(
    "cargo",
    [command, "--manifest-path", manifest, "--locked", ...rest],
    { env, stdio: "inherit" },
  );
}

const crate = ["-p", "readmax-web", "--lib", "--target", TARGET];
if (process.argv.includes("--check")) {
  cargo("clippy", ...crate, "--", "-D", "warnings");
} else {
  cargo("build", "--release", ...crate);
  const out = path.join(root, "src", "web", "pkg");
  mkdirSync(out, { recursive: true });
  cargo(
    "run",
    "-p",
    "readmax-web-bindgen",
    "--",
    path.join(target, TARGET, "release", "readmax_web.wasm"),
    out,
  );
}
