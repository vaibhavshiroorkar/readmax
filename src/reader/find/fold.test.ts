import { describe, expect, it } from "vitest";
import { fold, foldQuery, matchesIn } from "./fold";

/** The raw text of every match. */
const found = (raw: string, query: string) =>
  [...matchesIn(fold(raw), foldQuery(query))].map(([a, b]) => raw.slice(a, b));

describe("matching", () => {
  it("ignores capitals and accents, both ways", () => {
    expect(found("Caf\u00e9, CAFE, cafe\u0301!", "cafe")).toEqual([
      "Caf\u00e9",
      "CAFE",
      "cafe\u0301",
    ]);
    expect(found("a cafe", "CAF\u00c9")).toEqual(["cafe"]);
  });

  it("finds a phrase across a line break", () => {
    expect(found("a dark\n   night", "dark night")).toEqual(["dark\n   night"]);
  });

  it("finds the last word of the text", () => {
    expect(found("it was the end", "end")).toEqual(["end"]);
    expect(found("the end\u00e9", "ende")).toEqual(["end\u00e9"]);
  });

  it("matches curly quotes and long dashes with a keyboard's", () => {
    expect(found("\u201cI don\u2019t\u201d \u2014 he", `don't" - he`)).toEqual([
      "don\u2019t\u201d \u2014 he",
    ]);
  });

  it("reads through ligatures and soft hyphens", () => {
    expect(found("o\ufb03ce", "office")).toEqual(["o\ufb03ce"]);
    expect(found("o\ufb03ce", "off")).toEqual(["o\ufb03"]);
    expect(found("won\u00adder", "wonder")).toEqual(["won\u00adder"]);
  });

  it("keeps the vowel signs of Hindi", () => {
    const kitab = "\u0915\u093f\u0924\u093e\u092c";
    expect(found(`${kitab} x`, kitab)).toEqual([kitab]);
    expect(found(kitab, "\u0915\u0924\u092c")).toEqual([]);
  });

  it("handles letters outside the basic plane", () => {
    expect(found("\u{1f600} ok \u{1d400}", "a")).toEqual(["\u{1d400}"]);
    expect(found("\u{1f600} ok", "ok")).toEqual(["ok"]);
  });

  it("finds nothing for an empty query", () => {
    expect(foldQuery(" \n ")).toBe("");
    expect(found("text", "  ")).toEqual([]);
  });
});
