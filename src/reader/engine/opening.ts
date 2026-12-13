// Where a book opens the first time: on its cover page when it has one
// (asked for 2026-12-13), else at the start of its text, as foliate does.

interface Landmark {
  type: string[];
  href: string;
}

export interface OpeningBook {
  landmarks?: Landmark[] | null;
  /** The spine. EPUB sections have their href as `id`; PDF pages a number. */
  sections: { id: string | number; linear?: string }[];
}

const file = (href: string) => href.split("#")[0];
const name = (href: string) => file(href).split("/").pop()?.toLowerCase();

/** The cover page's href: the guide or landmarks entry of type cover when it
 *  names a page of the book, else a first page whose file is "cover.*". */
export function coverPage(book: OpeningBook): string | null {
  const isPage = (href: string) =>
    book.sections.some((s) => s.id === file(href));
  const marked = book.landmarks?.find((m) => m.type.includes("cover"));
  if (marked && isPage(marked.href)) return marked.href;
  const first = book.sections.find((s) => s.linear !== "no");
  if (typeof first?.id !== "string") return null;
  return name(first.id)?.split(".")[0] === "cover" ? first.id : null;
}
