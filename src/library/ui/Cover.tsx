import { useRef, useState } from "react";
import type { BookEntry } from "../books";
import { coverUrl, type CoverDirs } from "../library";
import { coverTone, displayTitle } from "../query";
import { useCoverSrc } from "../../web/covers";

/** In the apps a cover file has an address of its own. */
const useSrc: typeof useCoverSrc = __WEB__
  ? useCoverSrc
  : (url) => url ?? undefined;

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
  const image = useRef<HTMLImageElement>(null);
  const src = useSrc(url, image);
  // No native image drag: it would take the pointer from useBookDrag.
  if (url && url !== failed[source])
    return (
      <img
        className="cover"
        ref={image}
        src={src}
        onError={() => setFailed((current) => ({ ...current, [source]: url }))}
        alt=""
        loading="lazy"
        draggable={false}
      />
    );
  return (
    <MadeCover
      hash={book.hash}
      title={displayTitle(book)}
      author={book.author}
    />
  );
}

/** A drawn cover: a tone and the title. */
export function MadeCover({
  hash,
  title,
  author,
}: {
  hash: string;
  title: string;
  author: string | null;
}) {
  return (
    <div className="cover cover-made" style={{ background: coverTone(hash) }}>
      <span className="cover-made-title">{title}</span>
      {author && <span className="cover-made-author">{author}</span>}
    </div>
  );
}
