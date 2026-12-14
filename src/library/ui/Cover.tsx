import { useState } from "react";
import type { BookEntry } from "../books";
import { coverUrl, type CoverDirs } from "../library";
import { coverTone, displayTitle } from "../query";

/** The cached cover, or a typographic one in the book's own tone. */
export function Cover({ book, dir }: { book: BookEntry; dir: CoverDirs }) {
  const [failed, setFailed] = useState<
    Partial<Record<keyof CoverDirs, string>>
  >({});
  const version = book.customCoverVersion;
  const custom = coverUrl(dir.custom, `${book.hash}-${version}`, version);
  const cached = coverUrl(dir.cached, book.hash, book.coverVersion);
  const source = custom && custom !== failed.custom ? "custom" : "cached";
  const url = source === "custom" ? custom : cached;
  // No native image drag: it would take the pointer from useBookDrag.
  if (url && url !== failed[source])
    return (
      <img
        className="cover"
        src={url}
        onError={() => setFailed((current) => ({ ...current, [source]: url }))}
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
