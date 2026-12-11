// Copies PDF.js's runtime files (worker, character maps, standard fonts, layer
// CSS) from the vendored foliate-js into public/pdfjs/, where Vite serves them in
// dev and copies them into release builds. Source maps are left out.
// vite.config.ts points foliate-js's PDF loader at this folder.
import { cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const from = join(root, "vendor", "foliate-js", "vendor", "pdfjs");
const to = join(root, "public", "pdfjs");

rmSync(to, { recursive: true, force: true });
cpSync(from, to, {
  recursive: true,
  filter: (source) => !source.endsWith(".map") && !source.endsWith("pdf.mjs"),
});
console.log(`Copied PDF.js runtime files to ${to}`);
