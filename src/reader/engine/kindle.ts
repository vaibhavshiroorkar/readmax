// Kindle files foliate-js cannot read. Without this check a DRM-locked book
// opens as a blank or garbled page, since its text records are encrypted.

export const DRM_TEXT =
  "This Kindle book is locked with DRM, so only Amazon's Kindle apps can open it. A copy without DRM opens in Readmax.";
export const KFX_TEXT =
  "This is a KFX Kindle book. Only Amazon's Kindle apps open that format.";

/** Why a Kindle file cannot open, or null when foliate-js can try it. */
export function kindleLock(bytes: ArrayBuffer): string | null {
  const b = new Uint8Array(bytes);
  const text = (from: number, to: number) =>
    String.fromCharCode(...b.subarray(from, to));
  // KFX containers: "CONT", or "DRMION" between two marker bytes when locked.
  if (text(1, 7) === "DRMION") return DRM_TEXT;
  if (text(0, 4) === "CONT") return KFX_TEXT;
  if (b.length < 86 || !["BOOKMOBI", "TEXtREAd"].includes(text(60, 68)))
    return null;
  // Record 0 starts with the PalmDOC header; its encryption field is at 12.
  const view = new DataView(bytes);
  const record0 = view.getUint32(78);
  if (record0 + 14 > b.length) return null;
  return view.getUint16(record0 + 12) === 0 ? null : DRM_TEXT;
}
