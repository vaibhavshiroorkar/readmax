import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FOLIATE_PATCHES, patchFoliate } from "./foliatePatches.ts";

function vendored(file: string): string {
  const url = new URL(`../../vendor/foliate-js/${file}`, import.meta.url);
  return readFileSync(fileURLToPath(url), "utf-8");
}

describe("foliate-js patches", () => {
  it("treats a scroll within a pixel of the target as already there", () => {
    // A tap turn slid to the next page, then the snap from the same touch
    // dragged it back: the WebView rounds scrollLeft to device pixels, so
    // 386.667 never equalled the page offset 386.75 and the snap animated.
    const code = patchFoliate(
      "vendor/foliate-js/paginator.js",
      vendored("paginator.js"),
    );
    expect(code).not.toContain("if (element[scrollProp] === offset) {");
    expect(code).toContain("if (Math.abs(element[scrollProp] - offset) < 1) {");
  });

  it("keeps the PDF.js path rewrite", () => {
    const code = patchFoliate("vendor/foliate-js/pdf.js", vendored("pdf.js"));
    expect(code).toContain("new URL(`pdfjs/${path}`, document.baseURI)");
  });

  it("fails loudly when foliate-js changes a patched line", () => {
    expect(() =>
      patchFoliate("vendor/foliate-js/paginator.js", "// rewritten upstream"),
    ).toThrow(/paginator\.js changed/);
  });

  it("leaves other files alone", () => {
    expect(patchFoliate("src/main.tsx", "const a = 1")).toBeNull();
    expect(FOLIATE_PATCHES.length).toBeGreaterThan(0);
  });
});
