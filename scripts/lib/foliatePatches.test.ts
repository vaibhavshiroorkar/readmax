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

  it("gives the page strip a scrolling layer, held against sideways wheels", () => {
    // With overflow: hidden every frame of a page turn re-rastered the page.
    const code = patchFoliate(
      "vendor/foliate-js/paginator.js",
      vendored("paginator.js"),
    )!;
    const container = /\n {8}#container \{[^}]*\}/.exec(code)?.[0] ?? "";
    expect(container).toContain("overflow: auto;");
    expect(container).toContain("scrollbar-width: none;");
    expect(code).toContain("this.addEventListener('wheel', holdWheel, opts)");
    expect(code).toContain("doc.addEventListener('wheel', holdWheel, opts)");
  });

  it("puts the page strip back when anything but foliate scrolls it", () => {
    // A selection drag held at the edge auto-scrolled the strip 13 pages
    // and left it between two pages (seen in the browser, 2026-12-16).
    const code = patchFoliate(
      "vendor/foliate-js/paginator.js",
      vendored("paginator.js"),
    )!;
    const guard = code.indexOf("strip.addEventListener('scroll'");
    expect(guard).toBeGreaterThan(-1);
    expect(code).toContain("placed[prop] = native.get.call(strip)");
    // It must run before foliate's own scroll listeners read the position.
    expect(guard).toBeLessThan(
      code.indexOf("this.#container.addEventListener('scroll'"),
    );
  });

  it("counts a line at the very top of scrolled text as in view", () => {
    const code = patchFoliate(
      "vendor/foliate-js/paginator.js",
      vendored("paginator.js"),
    );
    expect(code).toContain("this.start + this.#margin - 1,");
  });

  it("reports the page after a jump inside a spread", () => {
    const code = patchFoliate(
      "vendor/foliate-js/fixed-layout.js",
      vendored("fixed-layout.js"),
    )!;
    const jump = code.slice(code.indexOf("if (index === this.#index) {"));
    const sameSpread = jump.slice(0, jump.indexOf("return"));
    expect(sameSpread).toContain("this.#reportLocation(reason)");
  });

  it("replaces a PDF page's text at a new size, and hands it out", () => {
    const code = patchFoliate("vendor/foliate-js/pdf.js", vendored("pdf.js"))!;
    const swap = code.indexOf(
      "doc.querySelector('.textLayer').replaceWith(container)",
    );
    expect(swap).toBeGreaterThan(code.indexOf("await textLayer.render()"));
    expect(code).toContain("getText: async () =>");
  });

  it("shows two columns when they are asked for, however wide a line may be", () => {
    const code = patchFoliate(
      "vendor/foliate-js/paginator.js",
      vendored("paginator.js"),
    )!;
    expect(code).toContain("this.hasAttribute('max-column-count')");
    // A new number of columns has to lay the page out again by itself.
    const change = code.slice(code.indexOf("case 'max-block-size':"));
    const upToRender = change.slice(0, change.indexOf("this.render()"));
    const columns = upToRender.indexOf("case 'max-column-count':");
    expect(columns).toBeGreaterThan(upToRender.indexOf("break"));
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
