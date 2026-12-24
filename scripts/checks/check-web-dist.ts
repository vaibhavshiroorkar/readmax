// Fails a web build whose page would let a book's scripts run (webCsp.ts).
// Part of `npm run build:web`, so the Pages workflow cannot publish one.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tauri from "../../src-tauri/tauri.conf.json" with { type: "json" };
import { findPolicyProblem, webCsp } from "../lib/webCsp.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const html = readFileSync(join(root, "dist-web", "index.html"), "utf8");
const problem = findPolicyProblem(html, webCsp(tauri.app.security.csp));
if (problem) {
  console.error(`web dist check failed: ${problem}`);
  process.exit(1);
}
console.log("web dist check passed.");
