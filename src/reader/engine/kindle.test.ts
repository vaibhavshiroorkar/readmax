import { describe, expect, it } from "vitest";
import { DRM_TEXT, KFX_TEXT, kindleLock } from "./kindle";

/** A Palm database with one record whose PalmDOC header has `encryption`. */
function mobi(encryption: number): ArrayBuffer {
  const bytes = new Uint8Array(78 + 8 + 2 + 16);
  const view = new DataView(bytes.buffer);
  bytes.set(
    [..."BOOKMOBI"].map((c) => c.charCodeAt(0)),
    60,
  );
  view.setUint16(76, 1);
  view.setUint32(78, 88);
  view.setUint16(88 + 12, encryption);
  return bytes.buffer;
}

const ascii = (s: string) =>
  new Uint8Array([...s].map((c) => c.charCodeAt(0))).buffer;

describe("kindleLock", () => {
  // A locked AZW opened as an empty page before this check.
  it("names DRM when the MOBI text is encrypted", () => {
    expect(kindleLock(mobi(2))).toBe(DRM_TEXT);
    expect(kindleLock(mobi(1))).toBe(DRM_TEXT);
  });

  it("lets an unlocked MOBI through", () => {
    expect(kindleLock(mobi(0))).toBeNull();
  });

  it("names KFX files, locked or not", () => {
    expect(kindleLock(ascii("\xeaDRMION\xee rest"))).toBe(DRM_TEXT);
    expect(kindleLock(ascii("CONT rest of file"))).toBe(KFX_TEXT);
  });

  it("ignores other files", () => {
    expect(kindleLock(ascii("PK\x03\x04 an epub"))).toBeNull();
    expect(kindleLock(new ArrayBuffer(0))).toBeNull();
  });
});
