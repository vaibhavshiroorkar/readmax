import { describe, expect, it } from "vitest";
import { toFile } from "./books";
import { book } from "./testing";

describe("book formats", () => {
  // foliate-js picks the FB2 and FBZ readers by MIME type or name.
  it("gives each format the MIME type foliate-js looks for", () => {
    const file = (fileName: string) =>
      toFile(book({ fileName }), new ArrayBuffer(1));
    expect(file("Alice.fb2").type).toBe("application/x-fictionbook+xml");
    expect(file("Alice.fbz").type).toBe("application/x-zip-compressed-fb2");
    expect(file("Alice.mobi").type).toBe("application/x-mobipocket-ebook");
    expect(file("Alice.AZW3").type).toBe("application/vnd.amazon.ebook");
    expect(file("notes.txt").type).toBe("application/octet-stream");
  });
});
