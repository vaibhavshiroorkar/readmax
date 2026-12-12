// Builds the offline dictionary Rust embeds (src-tauri/src/dictionary):
// Open English WordNet 2026 (CC BY 4.0, plus the WordNet licence), cut down
// to words, definitions, one example each and irregular forms. About 5 MB
// gzipped; DECISIONS.md, "word meaning: ship WordNet in the app".
//
// The source is downloaded once into src-tauri/dictionary/ (git-ignored)
// and refused unless its SHA-256 matches the pinned one.
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { convertWordnet, toTable } from "./wordnet.ts";

const SOURCE_URL =
  "https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026.xml.gz";
const SOURCE_SHA256 =
  "4be64823834af267cb311995bcd46fca7a64f1c7d5b5f21c3fd747f78b861c5c";
/** Bump the version when the table format changes; Rust names the same file. */
const OUTPUT = "oewn-2026-v2.tsv.gz";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = join(root, "src-tauri", "dictionary");
const source = join(dir, "english-wordnet-2026.xml.gz");
const output = join(dir, OUTPUT);

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function sourceBytes(): Promise<Buffer> {
  if (existsSync(source)) {
    const cached = readFileSync(source);
    if (sha256(cached) === SOURCE_SHA256) return cached;
    console.warn(
      `dictionary: cached ${source} has the wrong hash; downloading again`,
    );
  }
  console.log(`dictionary: downloading ${SOURCE_URL}`);
  const response = await fetch(SOURCE_URL);
  if (!response.ok)
    throw new Error(`dictionary: download failed, HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = sha256(bytes);
  if (hash !== SOURCE_SHA256)
    throw new Error(
      `dictionary: ${SOURCE_URL} has SHA-256 ${hash}, expected ${SOURCE_SHA256}. Refusing it.`,
    );
  writeFileSync(source, bytes);
  return bytes;
}

async function main() {
  if (existsSync(output)) return;
  mkdirSync(dir, { recursive: true });
  // Tables in an older format.
  for (const name of readdirSync(dir))
    if (name.endsWith(".tsv.gz") && name !== OUTPUT) rmSync(join(dir, name));
  const xml = gunzipSync(await sourceBytes()).toString("utf8");
  const data = convertWordnet(xml.split("\n"));
  const table = gzipSync(toTable(data), { level: 9 });
  writeFileSync(output, table);
  console.log(
    `dictionary: ${data.senses.length} senses, ${data.forms.length} forms, ${(table.length / 1e6).toFixed(1)} MB -> ${output}`,
  );
}

await main();
