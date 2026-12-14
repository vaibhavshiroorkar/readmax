import { readBook, toFile, type BookEntry } from "./books";
import { coversToRender, markNoCover, saveCover } from "./library";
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

export async function renderCovers(
  books: Map<string, BookEntry>,
  onCover: () => void,
) {
  const hashes = await coversToRender();
  if (hashes.length === 0) return;
  const { makeBook } = await import("foliate-js/view.js");
  for (const hash of hashes) {
    const entry = books.get(hash);
    if (!entry) continue;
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
