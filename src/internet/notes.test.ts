import { describe, expect, it } from "vitest";
import { book } from "../library/testing";
import { downloadText } from "./notes";

describe("download notes", () => {
  it("says what is being saved, with progress when known", () => {
    expect(downloadText({ state: "saving", name: "pg11.epub" })).toBe(
      "Saving pg11.epub...",
    );
    expect(downloadText({ state: "saving", name: "", percent: 40 })).toBe(
      "Saving a book: 40%",
    );
    expect(downloadText({ state: "saving", name: "" })).toBe(
      "Saving a book...",
    );
  });

  it("says where a saved book went", () => {
    expect(downloadText({ state: "saved", name: "pg11.epub" })).toBe(
      "Saved pg11.epub to your library.",
    );
  });

  it("says when the library already has the book", () => {
    const dune = book({ title: "Dune" });
    expect(downloadText({ state: "already", name: "d.epub", book: dune })).toBe(
      "Dune is already in your library.",
    );
  });

  it("explains a refusal and a failure", () => {
    expect(downloadText({ state: "refused", name: "setup.exe" })).toBe(
      "setup.exe is not a book. Readmax saves EPUB, PDF, CBZ, MOBI, AZW3 and FB2 files.",
    );
    expect(downloadText({ state: "refused", name: "" })).toBe(
      "That file is not a book. Readmax saves EPUB, PDF, CBZ, MOBI, AZW3 and FB2 files.",
    );
    expect(
      downloadText({ state: "failed", name: "", message: "HTTP 403" }),
    ).toBe("Could not save the book: HTTP 403");
    expect(downloadText({ state: "failed", name: "a.pdf" })).toBe(
      "Could not save a.pdf.",
    );
    expect(downloadText({ state: "noFolder", name: "" })).toBe(
      "Add a library folder first: books you download go into it.",
    );
  });
});
