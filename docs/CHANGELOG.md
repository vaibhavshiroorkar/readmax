# Changelog

## Unreleased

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
