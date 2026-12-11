// PDF covers are rendered here, with the PDF.js that foliate-js bundles, since
// Rust has no PDF renderer. One book at a time, so the library stays responsive.
import { toFile, readBook, type BookEntry } from "./books";
import { markNoCover, pdfsWithoutCover, saveCover } from "./library";
import { logFailure } from "../util/log";

interface FoliatePdf {
  getCover(): Promise<Blob | null>;
  destroy(): void;
}

let running = false;

/**
 * Renders covers for PDFs that have none. `onCover` runs after each one so the
 * grid can show it. Safe to call often: a second call while one runs returns.
 */
export async function renderPdfCovers(
  books: Map<string, BookEntry>,
  onCover: () => void,
): Promise<void> {
  if (running) return;
  running = true;
  try {
    const hashes = await pdfsWithoutCover();
    if (hashes.length === 0) return;
    const { makePDF } = (await import("foliate-js/pdf.js")) as {
      makePDF(file: File): Promise<FoliatePdf>;
    };
    for (const hash of hashes) {
      const entry = books.get(hash);
      if (!entry) continue;
      let pdf: FoliatePdf | null = null;
      try {
        pdf = await makePDF(toFile(entry, await readBook(hash)));
        const blob = await pdf.getCover();
        if (blob) await saveCover(hash, blob);
        else await markNoCover(hash);
        onCover();
      } catch (e) {
        logFailure("PDF_COVER_FAILED", e);
        await markNoCover(hash);
      } finally {
        pdf?.destroy();
      }
    }
  } finally {
    running = false;
  }
}
