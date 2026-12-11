// Checks a production frontend build (dist/) for problems tests cannot see.
// Run after `npm run build`; scripts/ci_local.sh does this.
//
// 1. foliate-js's PDF loader once compiled to an unresolved import.meta.glob,
//    so PDFs failed outside dev. The PDF.js runtime files must ship in dist/pdfjs/.
// 2. Benchmark code and its test book must not ship in a release build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dist = join(root, "dist");

export function findProblems(distDir: string): string[] {
  const problems: string[] = [];
  const assets = join(distDir, "assets");
  if (!existsSync(assets)) return [`${assets} is missing: run npm run build`];

  for (const file of ["pdf.worker.mjs", "text_layer_builder.css"])
    if (!existsSync(join(distDir, "pdfjs", file)))
      problems.push(`dist/pdfjs/${file} is missing`);
  for (const dir of ["cmaps", "standard_fonts"])
    if (!existsSync(join(distDir, "pdfjs", dir)))
      problems.push(`dist/pdfjs/${dir}/ is missing`);

  for (const name of readdirSync(assets)) {
    if (name.endsWith(".epub")) problems.push(`test book shipped: ${name}`);
    if (!name.endsWith(".js")) continue;
    const code = readFileSync(join(assets, name), "utf8");
    if (code.includes("import.meta.glob"))
      problems.push(`${name} has an unresolved import.meta.glob`);
    if (code.includes("BENCH_RESULT"))
      problems.push(`${name} contains benchmark code`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = findProblems(dist);
  if (problems.length > 0) {
    console.error(`dist check failed:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log("dist check passed.");
}
