import { describe, expect, it } from "vitest";
import { book } from "../testing";
import { droppedText, hoverText, type Dropped } from "./useFileDrop";

const dropped = (over: Partial<Dropped>): Dropped => ({
  added: [],
  copied: [],
  already: [],
  skipped: [],
  failed: [],
  ...over,
});

const there = (name: string) => ({ name, path: `C:/${name}`, hash: name });

describe("dropping files from File Explorer", () => {
  it("names a book it already has by its title, and counts several", () => {
    const already = [there("a.epub"), there("b.epub")];
    const title = (hash: string) => (hash === "a.epub" ? "Dune" : null);
    const say = (n: number) =>
      droppedText(dropped({ already: already.slice(0, n) }), title).notice;
    expect(say(1)).toBe("Dune is already in your library.");
    expect(say(2)).toBe("2 books are already in your library.");
  });

  it("says how many books will be added, or what Readmax takes", () => {
    expect(hoverText(null)).toBeNull();
    expect(hoverText(1)).toBe("Drop to add 1 book");
    expect(hoverText(3)).toBe("Drop to add 3 books");
    expect(hoverText(0)).toBe(
      "Readmax adds EPUB, PDF, CBZ, MOBI, AZW3 and FB2 files.",
    );
  });

  it("names one added book, counts several, and says what was left out", () => {
    const one = book({ hash: "a", title: "Dune" });
    expect(droppedText(dropped({ added: [one] }))).toEqual({
      notice: "Added Dune.",
      error: null,
    });
    const said = droppedText(
      dropped({
        added: [one, book({ hash: "b" })],
        skipped: ["notes.txt"],
        failed: ["broken.epub"],
      }),
    );
    expect(said.notice).toBe(
      "Added 2 books. Left out notes.txt: Readmax adds EPUB, PDF, CBZ, MOBI, AZW3 and FB2 files, and folders through Add books.",
    );
    expect(said.error).toBe("Could not add broken.epub.");
  });

  it("says what a drop on a folder open in My files copied", () => {
    expect(
      droppedText(
        dropped({ copied: ["Dune.epub"], already: [there("Emma.epub")] }),
      ),
    ).toEqual({
      notice:
        "Added Dune.epub to the open folder. Emma.epub is already in your library.",
      error: null,
    });
    expect(droppedText(dropped({ copied: ["a.epub", "b.epub"] })).notice).toBe(
      "Added 2 books to the open folder.",
    );
  });
});
