import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { themeStyle } from "../reader/ui/readerStyle";
import { THEMES } from "../reader/settings/themes";

const css = readdirSync("src", { recursive: true, encoding: "utf-8" })
  .filter((file) => file.endsWith(".css"))
  .map((file) => readFileSync(join("src", file), "utf-8"))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  ([, selector, body]) => ({ selector: selector.trim(), body }),
);

describe("the switch inside a book", () => {
  // An unknown colour makes the whole background invalid: the track of an
  // off switch then vanished in the reader, which has no Settings colours.
  it("uses only colours the reader has too", () => {
    const known = new Set([
      ...Object.keys(themeStyle(THEMES.light)),
      ...rules
        .filter((rule) => rule.selector === ".reader-screen")
        .flatMap((rule) => rule.body.match(/--[\w-]+(?=:)/g) ?? []),
    ]);
    const missing = rules
      // The library's button rules name the rows only to leave them out.
      .filter((rule) => !rule.selector.includes(":not(.settings *"))
      .filter((rule) => /\.settings-(switch|toggle)/.test(rule.selector))
      .flatMap((rule) =>
        [...rule.body.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]),
      )
      .filter((name) => !known.has(name));
    expect(missing).toEqual([]);
  });
});
