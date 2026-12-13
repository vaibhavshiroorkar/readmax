import { describe, expect, it } from "vitest";
import { textToSearch, wordToDefine } from "./selection";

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

describe("textToSearch", () => {
  it("offers a word, a sentence or a paragraph on one line", () => {
    expect(textToSearch(" serendipity ")).toBe("serendipity");
    expect(textToSearch("It is a truth\n  universally acknowledged")).toBe(
      "It is a truth universally acknowledged",
    );
    expect(textToSearch("1813")).toBe("1813");
  });

  it("offers nothing without a letter or a digit", () => {
    expect(textToSearch("")).toBeNull();
    expect(textToSearch(" \n ")).toBeNull();
    expect(textToSearch("...!")).toBeNull();
  });
});
