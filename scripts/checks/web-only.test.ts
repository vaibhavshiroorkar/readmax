import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { expect, it } from "vitest";

const src = join(import.meta.dirname, "..", "..", "src");

function fileOf(from: string, name: string): string | undefined {
  const path = join(dirname(from), name);
  return [path, `${path}.ts`, `${path}.tsx`].find(
    (p) => /\.tsx?$/.test(p) && existsSync(p),
  );
}

/** Every file that `file` brings along by plain imports. */
function reached(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = readFileSync(file, "utf8");
  const imports =
    /^(?:import|export)\s+(?!type\b)(?:[^"';]*\sfrom\s+)?"(\.[^"]+)"/gm;
  for (const [, name] of code.matchAll(imports)) {
    const next = fileOf(file, name);
    if (next) reached(next, seen);
  }
  return seen;
}

it("keeps the browser's library out of the apps", () => {
  // Vite builds a worker as soon as it reads the file that starts it, also
  // when __WEB__ then drops that code. The apps have no readmax-core.
  const files = [...reached(join(src, "App.tsx"))].map((f) =>
    relative(src, f).replaceAll("\\", "/"),
  );
  expect(files).toContain("library/ui/Cover.tsx");
  expect(files.filter((f) => f.startsWith("web/")).sort()).toEqual([
    "web/covers.ts",
    "web/history.ts",
    "web/openBook.ts",
  ]);
});
