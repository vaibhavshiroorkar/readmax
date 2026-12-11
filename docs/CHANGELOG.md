# Changelog

## Unreleased

## 0.3.1 (2026-12-11)

- Windows installer that updates itself. On start, ReadMax checks the public [readmax-releases](https://github.com/vaibhavshiroorkar/readmax-releases) repo and offers "Install and restart". The update must carry the ReadMax updater signature.
- Signed Android APK in each release, for install and updates through Obtainium.
- The home screen shows the app version.
- Release workflow: a version tag builds and signs both, and `npm run release:publish -- vX.Y.Z` uploads them.

## 0.3.0 (2026-12-11)

- Open EPUB, PDF and CBZ from a file dialog on Windows. The home screen lists recent books.
- Reader settings, saved per device: paged or scrolled, light, sepia or dark theme, font, text size, line spacing, margins, column width, justification, and page fit for PDF and comics.
- Tap zones (left, middle, right), arrow keys, Page Up/Down and Space. A middle tap hides or shows the bars.
- Table of contents panel.
- The reading position is saved on each page turn by the reader (not on re-layout) and restored on open: a CFI with a text snippet for EPUB, a page index for PDF and comics.
- Books are identified by a partial MD5 of their content (KOReader scheme). Rust keeps books and positions in SQLite and reads only files the user picked.
- Content Security Policy: scripts inside books are blocked in release builds.
- PDF.js runtime files now ship in release builds (they were missing, so PDFs would have failed outside dev). `scripts/checks/check-dist.ts` guards this in CI.
- `npm run samples` writes test books: a novel, a scripted EPUB for the CSP check, a PDF and a comic.

## 0.2.0 (2026-12-11)

- foliate-js vendored as a git submodule (`vendor/foliate-js`, pinned commit). Clone with `--recurse-submodules`.
- Benchmark book generator: `npm run bench:fixture` writes the same EPUB on every machine.
- `ReaderView`: React wrapper around `<foliate-view>`.
- Benchmark screen, in dev builds and builds made with `VITE_BENCH=1`: page-turn timing (layout and paint) and Android folder-scan timing. Results go to the log as `BENCH_RESULT` and `SCAN_RESULT` lines.
- Android project (`src-tauri/gen/android`) builds and runs on the emulator.
- `library` Tauri plugin (`src-tauri/plugins/library`): Android folder picker with a kept read grant, and two tree listers to compare.
- `scripts/bench/push-scan-folder.sh`: puts a fixed 500-file tree on a device.
- CI checks out submodules and checks every crate in the Cargo workspace.
- M1 measurements for Windows and the Android emulator, in [DECISIONS.md](DECISIONS.md).
- `docs/COMPETITORS.md`: competitor research (apps, user opinion, media, sources) and a living table of what ReadMax takes from each app.

## 0.1.0 (2026-12-11)

- Tauri 2 + React + Vite + TypeScript app that opens an empty ReadMax window.
- Lint (ESLint), format check (Prettier), tests (Vitest, cargo test) and clippy.
- One CI script, `scripts/ci_local.sh`, run by GitHub Actions and by a pre-push hook.
- Project docs: README, pending list, decision log, security notes.
