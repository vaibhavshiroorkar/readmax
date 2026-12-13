import { describe, expect, it } from "vitest";
import { wordToDefine } from "./selection";

describe("wordToDefine", () => {
  it("offers a word or a short phrase", () => {
    expect(wordToDefine("  serendipity, ")).toBe("serendipity");
    expect(wordToDefine("ice cream")).toBe("ice cream");
    expect(wordToDefine("“Darcy’s”")).toBe("Darcy’s");
  });

  it("offers nothing for a sentence, a number or an empty selection", () => {
    expect(wordToDefine("It is a truth universally acknowledged")).toBeNull();
    expect(wordToDefine("1813")).toBeNull();
    expect(wordToDefine("   ")).toBeNull();
    expect(wordToDefine("")).toBeNull();
  });
});
