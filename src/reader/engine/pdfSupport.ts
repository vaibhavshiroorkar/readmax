// PDF.js 5.5 uses new parts of JavaScript as they come, in the page and in
// its worker. getOrInsertComputed (Chrome 145) is the newest it cannot do
// without. On an older WebView a PDF fails with a raw error or, from 119 to
// 127, never opens and says nothing. Update this when vendor/foliate-js
// brings a new PDF.js.

export const PDF_TOO_OLD_TEXT =
  "This device's WebView is too old to show PDFs. Update Android System WebView and Chrome in the Play Store (on a computer, update your browser), then open the book again. Other books still open.";

/** Why this WebView cannot show the format, or null when it can. */
export function pdfLock(format: string): string | null {
  return format === "pdf" && !("getOrInsertComputed" in Map.prototype)
    ? PDF_TOO_OLD_TEXT
    : null;
}
