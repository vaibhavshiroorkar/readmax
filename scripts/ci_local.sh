#!/usr/bin/env bash
# One list of CI steps, run the same way by GitHub Actions and the pre-push hook.
set -euo pipefail

cd "$(dirname "$0")/.."

step() { printf '\n==> %s\n' "$1"; }

step "npm ci (fails if package-lock.json is out of date)"
npm ci

step "Typecheck"
npm run typecheck

step "Lint"
npm run lint

step "Format check"
npm run format:check

step "Frontend tests"
npm test

# The Rust build embeds dist/, so the frontend must be built first.
step "Frontend build"
npm run build

step "Release build check"
node scripts/checks/check-dist.ts

step "Rust format check"
cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check

step "Clippy"
cargo clippy --manifest-path src-tauri/Cargo.toml --locked --workspace --all-targets -- -D warnings

step "Rust tests"
cargo test --manifest-path src-tauri/Cargo.toml --locked --workspace

# Desktop-only APIs (the folder dialog, the updater) compile on Windows but
# break the Android release build, which only runs on a tag. Type-check the
# Android target here so that shows up before tagging.
step "Android check (clippy, arm64)"
ndk="${NDK_HOME:-${ANDROID_NDK_LATEST_HOME:-}}"
if [ -z "$ndk" ] && [ -n "${LOCALAPPDATA:-}" ]; then
  sdk_ndk="$LOCALAPPDATA/Android/Sdk/ndk"
  [ -d "$sdk_ndk" ] && ndk="$sdk_ndk/$(ls "$sdk_ndk" | sort -V | tail -1)"
fi
if [ -z "$ndk" ] || [ ! -d "$ndk" ]; then
  echo "No Android NDK found. Set NDK_HOME, or install one with Android Studio." >&2
  exit 1
fi
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*) host=windows-x86_64 cc_suffix=.cmd ar_suffix=.exe ;;
  *) host=linux-x86_64 cc_suffix= ar_suffix= ;;
esac
bin="$ndk/toolchains/llvm/prebuilt/$host/bin"
CC_aarch64_linux_android="$bin/aarch64-linux-android29-clang$cc_suffix" \
  AR_aarch64_linux_android="$bin/llvm-ar$ar_suffix" \
  cargo clippy --manifest-path src-tauri/Cargo.toml --locked --target aarch64-linux-android --lib -- -D warnings

# The library in browsers is the same Rust, built for WebAssembly. What
# compiles for Windows can still fail there (threads, files, clocks).
step "Web library (clippy, build, tests)"
node scripts/assets/build-core.ts --check
npm run build:core
npm run test:web

# Clippy does not see the Kotlin plugin or MainActivity. Building the APK
# does, so a Kotlin error shows up here and not first in a release. Without
# keystore.properties (as in CI) Gradle leaves the APK unsigned.
# The pre-push hook skips this step (READMAX_SKIP_APK=1): it is the slowest,
# and GitHub CI still runs it on every push (DECISIONS.md, 2026-12-12,
# "faster pushes").
if [ "${READMAX_SKIP_APK:-}" = "1" ]; then
  step "Android build: skipped before push, GitHub CI runs it"
else
  step "Android build (Kotlin and Gradle, arm64)"
  NDK_HOME="$ndk" npx tauri android build --apk --target aarch64 --ci
fi

printf '\nAll CI steps passed.\n'
