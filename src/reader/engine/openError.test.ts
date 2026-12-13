import { describe, expect, it } from "vitest";
import { openErrorText } from "./openError";

describe("openErrorText", () => {
  // A book opened with the old "Open a file" lost its grant at the next
  // restart, and the reader showed Android's raw exception.
  it("tells how to get a lost Android grant back", () => {
    const raw =
      "Permission Denial: reading com.android.externalstorage.ExternalStorageProvider uri content://x requires that you obtain access using ACTION_OPEN_DOCUMENT or related APIs";
    expect(openErrorText(raw)).toBe(
      "Readmax can no longer read this file. Open it again with Add books, then Open a file.",
    );
  });

  it("passes other errors through", () => {
    expect(openErrorText("not a zip file")).toBe("not a zip file");
  });
});
