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

printf '\nAll CI steps passed.\n'
