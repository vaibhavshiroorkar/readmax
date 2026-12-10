import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildBenchEpub, seededRandom } from "./epub-fixture.ts";

const small = { chapters: 3, wordsPerChapter: 200, seed: 1 };

describe("buildBenchEpub", () => {
  it("gives identical bytes for identical options", () => {
    expect(buildBenchEpub(small)).toEqual(buildBenchEpub(small));
  });

  it("gives different bytes for a different seed", () => {
    expect(buildBenchEpub(small)).not.toEqual(
      buildBenchEpub({ ...small, seed: 2 }),
    );
  });

  it("stores mimetype first and uncompressed, as EPUB requires", () => {
    const bytes = buildBenchEpub(small);
    // Local file header: name length at offset 26, compression method at offset 8, name at 30.
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    const nameLength = view.getUint16(26, true);
    expect(strFromU8(bytes.subarray(30, 30 + nameLength))).toBe("mimetype");
    expect(view.getUint16(8, true)).toBe(0);
  });

  it("lists every chapter in the spine", () => {
    const files = unzipSync(buildBenchEpub(small));
    const opf = strFromU8(files["OEBPS/package.opf"]);
    expect(opf.match(/<itemref /g)).toHaveLength(3);
    expect(files["OEBPS/chapter-03.xhtml"]).toBeDefined();
  });
});

describe("seededRandom", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
