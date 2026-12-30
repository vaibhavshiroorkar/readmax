import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMMANDS } from "./commands";

const read = (path: string) => readFileSync(path, "utf8");

/** The names in the app's own list of commands (src-tauri/src/lib.rs). */
function appCommands(): string[] {
  const list = /generate_handler!\[([\s\S]*?)\n\s*\]\)/.exec(
    read("src-tauri/src/lib.rs"),
  );
  if (!list) throw new Error("lib.rs has no generate_handler! list");
  return [...list[1].matchAll(/::(\w+),/g)].map((m) => m[1]);
}

/** The commands the page calls by name: invoke("..."), organize("...") in
 *  library.ts, and the Android plugin's, wherever they are written. */
function pageCommands(): string[] {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .filter((f) => !/^web[\\/]/.test(f));
  const call = /\b(?:invoke|organize)(?:<[^()]*>)?\(\s*"([^"]+)"/g;
  const plugin = /"(plugin:library\|\w+)"/g;
  return files.flatMap((f) => {
    const code = read(join("src", f));
    return [...code.matchAll(call), ...code.matchAll(plugin)].map((m) => m[1]);
  });
}

const called = [...new Set([...appCommands(), ...pageCommands()])];

describe("COMMANDS", () => {
  it("finds the commands to check", () => {
    // One of each kind, so a changed pattern cannot pass by finding nothing.
    expect(called).toEqual(
      expect.arrayContaining([
        "library_books",
        "google_open",
        "set_tags",
        "plugin:library|set_bars",
      ]),
    );
    expect(appCommands().length).toBeGreaterThan(100);
  });

  it("has an answer for every command", () => {
    expect(called.filter((name) => !(name in COMMANDS))).toEqual([]);
  });

  it("names no command that is gone", () => {
    expect(Object.keys(COMMANDS).filter((n) => !called.includes(n))).toEqual(
      [],
    );
  });

  it("says why a command is hidden", () => {
    const empty = Object.entries(COMMANDS).filter(
      ([, a]) => typeof a === "object" && !a.hidden.trim(),
    );
    expect(empty).toEqual([]);
  });
});
