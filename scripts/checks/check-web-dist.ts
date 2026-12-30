// Fails a web build whose page would let a book's scripts run (webCsp.ts), or
// whose Rust library is too much to load on a phone.
// Part of `npm run build:web`, so the Pages workflow cannot publish one.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import tauri from "../../src-tauri/tauri.conf.json" with { type: "json" };
import { findPolicyProblem, webCsp } from "../lib/webCsp.ts";

/** As sent, so gzipped. It is about 1.5 MB today. */
const MOST_BYTES = 4_000_000;

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const html = readFileSync(join(root, "dist-web", "index.html"), "utf8");
const assets = join(root, "dist-web", "assets");

function findSizeProblem(): string | null {
  const size = readdirSync(assets)
    .filter((f) => f.endsWith(".wasm"))
    .reduce((n, f) => n + gzipSync(readFileSync(join(assets, f))).length, 0);
  if (size === 0) return "the library (a .wasm file) is missing";
  return size > MOST_BYTES
    ? `the library is ${size} bytes gzipped, over ${MOST_BYTES}`
    : null;
}

const problem =
  findPolicyProblem(html, webCsp(tauri.app.security.csp)) ?? findSizeProblem();
if (problem) {
  console.error(`web dist check failed: ${problem}`);
  process.exit(1);
}
console.log("web dist check passed.");
