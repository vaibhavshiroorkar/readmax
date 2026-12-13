/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// jsdom does no layout, so this checks the rule itself. A small cover once
// showed "Benchmar / k" because the title could break anywhere.
const css = readFileSync(new URL("./library.css", import.meta.url), "utf-8");

function rules(selector: string): string[] {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "g");
  return [...css.matchAll(re)].map((m) => m[1]);
}

describe("made cover title", () => {
  it("breaks between words only", () => {
    const found = rules(".cover-made-title");
    expect(found.length).toBeGreaterThan(0);
    for (const body of found) {
      expect(body).not.toMatch(/overflow-wrap:\s*(anywhere|break-word)/);
      expect(body).not.toMatch(/word-break:\s*break-all/);
    }
  });
});
