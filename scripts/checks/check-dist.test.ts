import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findProblems } from "./check-dist.ts";

function fakeDist(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "readmax-dist-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  return dir;
}

const goodPdfjs = {
  "pdfjs/pdf.worker.mjs": "",
  "pdfjs/text_layer_builder.css": "",
  "pdfjs/cmaps/a.bcmap": "",
  "pdfjs/standard_fonts/a.pfb": "",
};

describe("findProblems", () => {
  it("passes a good build", () => {
    expect(
      findProblems(fakeDist({ ...goodPdfjs, "assets/index.js": "ok" })),
    ).toEqual([]);
  });

  it("catches the unresolved PDF.js glob (regression)", () => {
    const dir = fakeDist({
      ...goodPdfjs,
      "assets/pdf.js": "new URL(import.meta.glob(`vendor/pdfjs/*`))",
    });
    expect(findProblems(dir)).toEqual([
      "pdf.js has an unresolved import.meta.glob",
    ]);
  });

  it("catches missing PDF.js files and shipped benchmark code", () => {
    const problems = findProblems(
      fakeDist({
        "assets/bench.js": 'log("BENCH_RESULT")',
        "assets/bench-1.epub": "",
      }),
    );
    expect(problems).toContain("dist/pdfjs/pdf.worker.mjs is missing");
    expect(problems).toContain("bench.js contains benchmark code");
    expect(problems).toContain("test book shipped: bench-1.epub");
  });
});
