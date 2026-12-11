# ReadMax

A reader for EPUB, PDF and comics on Android and Windows. Your library and reading progress sync through your own Google Drive, for free.

Status: v0.3.1. On Windows, ReadMax opens EPUB, PDF and CBZ files and remembers your place. The library (M3) and Android reading (M4) come next: see [docs/PENDING.md](docs/PENDING.md).

## Install

Installers live in the public [readmax-releases](https://github.com/vaibhavshiroorkar/readmax-releases) repo, which also says how to install on Windows and Android. Installed copies update themselves on Windows; on Android, Obtainium updates them.

To make a release: bump the version and changelog, tag `vX.Y.Z` and push the tag. When the Release workflow passes, run `npm run release:publish -- vX.Y.Z`. Signing keys live in `%USERPROFILE%\\.readmax-keys` (see its README.txt).

## Get the code

foliate-js is a git submodule, so clone with it:

```
git clone --recurse-submodules https://github.com/vaibhavshiroorkar/readmax.git
```

In an existing clone: `git submodule update --init`.

## Run

Needs Rust, Node 24, and on Windows the WebView2 runtime (built into Windows 11).

```
npm install
npm run tauri dev
```

## Test

Runs every CI step locally: typecheck, lint, format check, tests, builds and clippy.

```
bash scripts/ci_local.sh
```

To run it before every push:

```
git config core.hooksPath .githooks
```

## Sample books

`npm run samples` writes test books to `samples/generated/`: a novel, a PDF, a comic, and `scripted.epub`, whose scripts must not run. Open them with "Open a book".

## Benchmarks

Dev builds show a "Benchmarks (dev)" button on the home screen. Each run writes one log line (`BENCH_RESULT` or `SCAN_RESULT`) with the full JSON result: stdout on Windows, logcat on Android.

On Windows, `npm run tauri dev`, then open the benchmark screen.

On an Android device or emulator (needs the Android SDK, NDK and `ANDROID_HOME`, `NDK_HOME` set), build an APK with the benchmark included and running on start:

```
VITE_BENCH=1 VITE_BENCH_AUTORUN=1 npm run tauri android build -- --debug --apk
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
adb logcat | grep -E "BENCH_RESULT|SCAN_RESULT"
```

For the folder-scan test, `bash scripts/bench/push-scan-folder.sh` puts a 500-file tree in `Download/ReadMaxScanTest`. In the app, open Folder scan and pick that folder.

## Docs

- [docs/PENDING.md](docs/PENDING.md): open work, in order.
- [docs/CHANGELOG.md](docs/CHANGELOG.md): finished work by version.
- [docs/DECISIONS.md](docs/DECISIONS.md): what was decided and why, including measurements.
- [docs/SECURITY.md](docs/SECURITY.md): what needs protecting and how.
- [docs/COMPETITORS.md](docs/COMPETITORS.md): what other readers do, what users say, and what ReadMax takes from each.
