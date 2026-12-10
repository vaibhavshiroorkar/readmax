# ReadMax

A reader for EPUB, PDF and comics on Android and Windows. Your library and reading progress sync through your own Google Drive, for free.

Status: early setup (v0.1.0). Nothing reads books yet. See [docs/PENDING.md](docs/PENDING.md) for what comes next.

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

## Docs

- [docs/PENDING.md](docs/PENDING.md): open work, in order.
- [docs/CHANGELOG.md](docs/CHANGELOG.md): finished work by version.
- [docs/DECISIONS.md](docs/DECISIONS.md): what was decided and why.
- [docs/SECURITY.md](docs/SECURITY.md): what needs protecting and how.
- [docs/COMPETITORS.md](docs/COMPETITORS.md): what other readers do, what users say, and what ReadMax takes from each.
