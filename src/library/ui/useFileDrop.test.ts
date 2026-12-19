import { describe, expect, it } from "vitest";
import { book } from "../testing";
import { droppedText, hoverText } from "./useFileDrop";

describe("dropping files from File Explorer", () => {
  it("says how many books will be added, or what Readmax takes", () => {
    expect(hoverText(null)).toBeNull();
    expect(hoverText(1)).toBe("Drop to add 1 book");
    expect(hoverText(3)).toBe("Drop to add 3 books");
    expect(hoverText(0)).toBe("Readmax adds EPUB, PDF and CBZ files.");
  });

  it("names one added book, counts several, and says what was left out", () => {
    const one = book({ hash: "a", title: "Dune" });
    expect(droppedText({ added: [one], skipped: [], failed: [] })).toEqual({
      notice: "Added Dune.",
      error: null,
    });
    const said = droppedText({
      added: [one, book({ hash: "b" })],
      skipped: ["notes.txt"],
      failed: ["broken.epub"],
    });
    expect(said.notice).toBe(
      "Added 2 books. Left out notes.txt: Readmax adds EPUB, PDF and CBZ files, and folders through Add books.",
    );
    expect(said.error).toBe("Could not add broken.epub.");
  });
});
