import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Messages show in the bottom snackbar (src/ui/Snackbar.tsx), never as a
// line at the top of the page that pushes the books down.
const read = (...parts: string[]) =>
  readFileSync(join("src", ...parts), "utf8");

describe("screen messages", () => {
  it("go through the snackbar in the library and the reader", () => {
    for (const file of [
      read("library", "ui", "LibraryScreen.tsx"),
      read("reader", "ui", "ReaderScreen.tsx"),
    ]) {
      expect(file).toContain("useSnackbar()");
      expect(file).toContain("snack.element");
    }
  });

  it("are not drawn into the library page's flow", () => {
    const library = read("library", "ui", "LibraryScreen.tsx");
    expect(library).not.toMatch(/className="(notice|error)"/);
    expect(library).not.toContain("UpdateBanner");
  });

  it("leave no old banner or toast styles behind", () => {
    const css =
      read("library", "ui", "library.css") +
      read("reader", "ui", "ReaderScreen.css");
    expect(css).not.toMatch(/\.(update-banner|reader-toast|reader-sync)\b/);
  });
});
