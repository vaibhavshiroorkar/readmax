import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every stylesheet under src/, as [path, text]. Read from disk: Vitest loads
 *  CSS imports, `?raw` ones included, as empty text. */
function stylesheets(dir = "src"): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return stylesheets(path);
    return e.name.endsWith(".css") ? [[path, readFileSync(path, "utf8")]] : [];
  });
}

/** `:hover` selectors that sit outside an `@media (hover: hover)` block. */
function bareHovers(css: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let hoverBlockDepth = -1;
  let selector = "";
  for (const ch of css) {
    if (ch === "{") {
      if (selector.includes("@media") && selector.includes("(hover: hover)")) {
        hoverBlockDepth = depth;
      } else if (selector.includes(":hover") && hoverBlockDepth < 0) {
        found.push(selector.trim());
      }
      depth++;
      selector = "";
    } else if (ch === "}") {
      depth--;
      if (depth === hoverBlockDepth) hoverBlockDepth = -1;
      selector = "";
    } else if (ch === ";") {
      selector = "";
    } else {
      selector += ch;
    }
  }
  return found;
}

describe("hover styles", () => {
  it("finds a bare hover rule and skips one inside the media query", () => {
    const css = `.a:hover { color: red; }
@media (hover: hover) { .b:hover { color: blue; } }`;
    expect(bareHovers(css)).toEqual([".a:hover"]);
  });

  // A tap on a touch screen sets :hover and leaves it set, so a button kept
  // a gray circle after it was tapped.
  it("apply only to devices that hover", () => {
    const sheets = stylesheets();
    expect(sheets.length).toBeGreaterThan(3);
    const bare = sheets.flatMap(([file, css]) =>
      bareHovers(css).map((s) => `${file}: ${s}`),
    );
    expect(bare).toEqual([]);
  });
});
