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
    // Of src/web only covers.ts calls like the page; the rest answers.
    .filter((f) => !/^web[\\/](?!covers\.ts$)/.test(f));
  const call = /\b(?:invoke|organize)(?:<[^()]*>)?\(\s*"([^"]+)"/g;
  const plugin = /"(plugin:library\|\w+)"/g;
  return files.flatMap((f) => {
    const code = read(join("src", f));
    return [...code.matchAll(call), ...code.matchAll(plugin)].map((m) => m[1]);
  });
}

/** The commands the shared library answers (src-tauri/web/src/library.rs). */
function coreCommands(): string[] {
  const body = /match command \{([\s\S]*?)\n\s*other => /.exec(
    read("src-tauri/web/src/library.rs"),
  );
  if (!body) throw new Error("library.rs has no match on the command");
  return [...body[1].matchAll(/^ {12}"(\w+)" =>/gm)].map((m) => m[1]);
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

  it("leaves to the shared library just what it answers", () => {
    const core = Object.keys(COMMANDS).filter((n) => COMMANDS[n] === "core");
    // The worker asks it to delete the book, then deletes the file itself.
    expect(coreCommands().sort()).toEqual([...core, "delete_book"].sort());
  });

  it("says why a command is hidden", () => {
    const empty = Object.entries(COMMANDS).filter(
      ([, a]) => typeof a === "object" && !a.hidden.trim(),
    );
    expect(empty).toEqual([]);
  });
});
