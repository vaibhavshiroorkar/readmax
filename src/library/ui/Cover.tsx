import { useState } from "react";
import type { BookEntry } from "../books";
import { coverUrl } from "../library";
import { coverTone, displayTitle } from "../query";

/** The cached cover, or a typographic one in the book's own tone. */
export function Cover({ book, dir }: { book: BookEntry; dir: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = coverUrl(dir, book);
  // No native image drag: it would take the pointer from useBookDrag.
  if (url && url !== failedUrl)
    return (
      <img
        className="cover"
        src={url}
        onError={() => setFailedUrl(url)}
        alt=""
        loading="lazy"
        draggable={false}
      />
    );
  return (
    <div
      className="cover cover-made"
      style={{ background: coverTone(book.hash) }}
    >
      <span className="cover-made-title">{displayTitle(book)}</span>
      {book.author && <span className="cover-made-author">{book.author}</span>}
    </div>
  );
}
