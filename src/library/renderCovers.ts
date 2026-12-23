import { readBook, toFile, type BookEntry } from "./books";
import { coversToRender, markNoCover, saveCover } from "./library";
import { pdfLock } from "../reader/engine/pdfSupport";
import { logFailure } from "../util/log";

async function imageThumbnail(image: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(image);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    if (!picture.naturalWidth || !picture.naturalHeight) return null;
    const scale = Math.min(
      1,
      360 / picture.naturalWidth,
      1080 / picture.naturalHeight,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Shortest gap between two "new covers" notices during a pass. Each notice
 *  reloads the whole library, which holds the database while it runs. */
const NOTICE_MS = 2000;

/** Draws the covers the native side could not, and calls `onCovers` when
 *  some are new: at most every NOTICE_MS, and once at the end. */
export async function renderCovers(
  books: Map<string, BookEntry>,
  onCovers: () => void,
) {
  const hashes = await coversToRender();
  if (hashes.length === 0) return;
  const { makeBook } = await import("foliate-js/view.js");
  let unseen = 0;
  let noticed = performance.now();
  const onCover = () => {
    unseen++;
    const now = performance.now();
    if (now - noticed < NOTICE_MS) return;
    noticed = now;
    unseen = 0;
    onCovers();
  };
  try {
    await drawEach(hashes, books, makeBook, onCover);
  } finally {
    if (unseen > 0) onCovers();
  }
}

async function drawEach(
  hashes: string[],
  books: Map<string, BookEntry>,
  makeBook: typeof import("foliate-js/view.js").makeBook,
  onCover: () => void,
) {
  for (const hash of hashes) {
    const entry = books.get(hash);
    // Left unmarked, so an update of the WebView draws it.
    if (!entry || pdfLock(entry.format)) continue;
    try {
      const book = await makeBook(toFile(entry, await readBook(hash, false)));
      try {
        const image = await book.getCover?.();
        const thumbnail =
          image &&
          (entry.format === "pdf" ? image : await imageThumbnail(image));
        if (!thumbnail) {
          await markNoCover(hash);
          continue;
        }
        await saveCover(hash, thumbnail);
        onCover();
      } finally {
        await book.destroy?.();
      }
    } catch (error) {
      logFailure("COVER_RENDER_FAILED", error);
      await markNoCover(hash);
    }
  }
}
