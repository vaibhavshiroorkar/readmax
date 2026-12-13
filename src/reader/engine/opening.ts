// Where a book opens the first time: on its cover page when it has one
// (asked for 2026-12-13), else at the start of its text, as foliate does.

interface Landmark {
  type: string[];
  href: string;
}

export interface OpeningBook {
  landmarks?: Landmark[] | null;
  resources?: {
    guide?: Landmark[];
    cover?: { href: string };
  };
  /** The spine. EPUB sections have their href as `id`; PDF pages a number. */
  sections: { id: string | number; linear?: string }[];
}

const file = (href: string) => href.split("#")[0];
const name = (href: string) => file(href).split("/").pop()?.toLowerCase();

/** Find a cover that is part of the spine, including non-linear front matter. */
export function coverPage(book: OpeningBook): string | null {
  const marked = [...(book.landmarks ?? []), ...(book.resources?.guide ?? [])]
    .filter((entry) =>
      entry.type.some((type) => type.toLowerCase() === "cover"),
    )
    .map((entry) => entry.href);
  if (book.resources?.cover?.href) marked.push(book.resources.cover.href);
  for (const href of marked) {
    const page = file(href);
    // A cover reference may name the image or a page outside the spine.
    if (book.sections.some((section) => section.id === page)) return page;
  }
  for (const section of book.sections) {
    if (typeof section.id !== "string") return null;
    const stem = name(section.id)?.replace(/\.[^.]+$/, "");
    if (stem && /^(front[-_ ]?)?cover([-_ ]?page)?$/.test(stem))
      return section.id;
    if (section.linear !== "no") break;
  }
  return null;
}
