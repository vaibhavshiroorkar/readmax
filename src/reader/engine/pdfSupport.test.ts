import { afterEach, describe, expect, it } from "vitest";
import { pdfLock, PDF_TOO_OLD_TEXT } from "./pdfSupport";

const map = Map.prototype as { getOrInsertComputed?: unknown };
const own = map.getOrInsertComputed;
afterEach(() => {
  if (own) map.getOrInsertComputed = own;
  else delete map.getOrInsertComputed;
});

// Before Chrome 145 a PDF failed with "Promise.withResolvers is not a
// function", or never opened and said nothing (119 to 127).
describe("pdfLock", () => {
  it("says an old WebView cannot show a PDF", () => {
    delete map.getOrInsertComputed;
    expect(pdfLock("pdf")).toBe(PDF_TOO_OLD_TEXT);
    expect(PDF_TOO_OLD_TEXT).toContain("too old");
  });

  it("lets other formats open there", () => {
    delete map.getOrInsertComputed;
    expect(pdfLock("epub")).toBeNull();
  });

  it("lets a PDF open on a new WebView", () => {
    map.getOrInsertComputed = () => undefined;
    expect(pdfLock("pdf")).toBeNull();
  });
});
