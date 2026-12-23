// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const code = readFileSync(join(root, "public/old-webview.js"), "utf8");
const html = readFileSync(join(root, "index.html"), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Chrome 80 to 102 have DecompressionStream, but not for "deflate-raw". */
class OldDecompression {
  constructor(format: string) {
    if (format === "deflate-raw") throw new TypeError("Unsupported format");
  }
}

function run(engine: "old" | "ancient" | "new", ua = "Linux; Android 11") {
  document.body.innerHTML = '<div id="root"></div>';
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
  if (engine !== "new")
    vi.stubGlobal(
      "DecompressionStream",
      engine === "old" ? OldDecompression : undefined,
    );
  new Function(code)();
  return document;
}

describe("old-webview.js", () => {
  it("says so on an engine that cannot run Readmax", () => {
    const doc = run("old");
    expect(doc.body.textContent).toContain("WebView is too old");
    expect(doc.body.textContent).toContain("Android System WebView");
    // Without the root the app cannot start behind the message.
    expect(doc.getElementById("root")).toBeNull();
  });

  it("says so where there is no decompression at all", () => {
    expect(run("ancient").body.textContent).toContain("WebView is too old");
  });

  it("names the browser outside Android", () => {
    const doc = run("old", "Mozilla/5.0 (Windows NT 10.0)");
    expect(doc.body.textContent).toContain("browser is too old");
    expect(doc.body.textContent).not.toContain("Android");
  });

  it("does nothing on an engine that can", () => {
    const doc = run("new");
    expect(doc.getElementById("root")).not.toBeNull();
    expect(doc.body.textContent).toBe("");
  });

  // The engines it is for cannot parse newer syntax; one modern token and
  // they show the blank page again.
  it("is plain ES5", () => {
    const es5 = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES5, removeComments: false },
    }).outputText;
    const squash = (s: string) => s.replace(/\s+/g, "");
    expect(squash(es5)).toBe(squash(code));
  });

  it("runs before the app, as a classic script", () => {
    const at = html.indexOf('<script src="/old-webview.js"></script>');
    expect(at).toBeGreaterThan(html.indexOf('id="root"'));
    expect(at).toBeLessThan(html.indexOf('type="module"'));
  });
});
