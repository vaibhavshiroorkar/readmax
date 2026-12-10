// Writes the benchmark EPUB that the dev-only benchmark screen loads.
// Run: npm run bench:fixture (also runs automatically before dev and build).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBenchEpub } from "./epub-fixture.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = join(root, "src", "bench", "fixtures", "bench.epub");

mkdirSync(dirname(out), { recursive: true });
const bytes = buildBenchEpub();
writeFileSync(out, bytes);
console.log(`Wrote ${out} (${(bytes.length / 1024).toFixed(0)} KiB)`);
