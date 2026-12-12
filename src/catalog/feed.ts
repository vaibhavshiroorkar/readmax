// Catalog feeds (OPDS) as the Catalogs view shows them. Atom feeds (OPDS 1)
// go through foliate-js's parser, which returns the OPDS 2 JSON shape, so
// one reader below handles both.
import { getFeed, SYMBOL } from "foliate-js/opds.js";

export interface NavLink {
  title: string;
  href: string;
  summary?: string;
}

export interface Download {
  href: string;
  type: string;
  label: string;
}

export interface Publication {
  title: string;
  authors: string[];
  summary?: string;
  cover?: string;
  /** Only free downloads in formats Readmax opens. */
  downloads: Download[];
}

export type Search =
  | { kind: "template"; template: string }
  /** An OpenSearch description to fetch for the template. */
  | { kind: "openSearch"; href: string };

export interface Feed {
  title: string;
  navigation: NavLink[];
  publications: Publication[];
  /** Books left out: loans, purchases, or formats Readmax cannot open. */
  hidden: number;
  next?: string;
  search?: Search;
}

/** What each book type is called when a link has no title of its own. */
export const BOOK_TYPES: Record<string, string> = {
  "application/epub+zip": "EPUB",
  "application/pdf": "PDF",
  "application/vnd.comicbook+zip": "CBZ",
  "application/x-cbz": "CBZ",
};

/** Free acquisitions only: no borrow, buy, subscribe or sample. */
const FREE = new Set([
  "http://opds-spec.org/acquisition",
  "http://opds-spec.org/acquisition/open-access",
]);

const THUMBNAILS = [
  "http://opds-spec.org/image/thumbnail",
  "http://opds-spec.org/thumbnail",
];
const IMAGES = ["http://opds-spec.org/image", "http://opds-spec.org/cover"];

/* Loose views of foliate's output and of OPDS 2 JSON. */
interface RawLink {
  rel?: string | string[] | null;
  href?: string | null;
  type?: string | null;
  title?: string | null;
  templated?: boolean;
}
type RawPerson = string | { name?: string };
interface RawPublication {
  metadata?: {
    title?: string;
    author?: RawPerson | RawPerson[];
    description?: string;
    [key: symbol]: { value?: string; type?: string } | undefined;
  };
  links?: RawLink[];
  images?: RawLink[];
}
interface RawNav extends RawLink {
  [key: symbol]: string | undefined;
}
interface RawFeed {
  metadata?: { title?: string };
  links?: RawLink[];
  navigation?: RawNav[];
  publications?: RawPublication[];
  groups?: RawFeed[];
}

const rels = (link: RawLink): string[] =>
  [link.rel ?? []].flat().filter((r): r is string => !!r);

const mediaType = (type?: string | null) =>
  (type ?? "").split(";")[0].trim().toLowerCase();

function absolute(href: string, base: string): string {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function isFeed(contentType: string, text: string): "atom" | "json" | null {
  const type = mediaType(contentType);
  const start = text.trimStart();
  if (type.endsWith("json") || start.startsWith("{")) return "json";
  if (
    type === "application/atom+xml" ||
    ((type.endsWith("xml") || type === "") && /<feed[\s>]/.test(start))
  )
    return "atom";
  return null;
}

function toRaw(text: string, contentType: string, url: string): RawFeed {
  const kind = isFeed(contentType, text);
  if (kind === "json") return JSON.parse(text) as RawFeed;
  if (kind === "atom") {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (
      doc.querySelector("parsererror") ||
      doc.documentElement.localName !== "feed"
    )
      throw new Error(`${url} is not a catalog feed (broken XML)`);
    return getFeed(doc) as RawFeed;
  }
  throw new Error(`${url} is not a catalog feed (${contentType || "no type"})`);
}

function plainText(content?: { value?: string; type?: string }) {
  if (!content?.value) return undefined;
  const text =
    content.type === "xhtml" || content.type === "html"
      ? (new DOMParser().parseFromString(
          // A space after each block, or "images.Title" runs together.
          content.value.replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, "$& "),
          "text/html",
        ).body.textContent ?? "")
      : content.value;
  const flat = text.replace(/\s+/g, " ").trim();
  return flat || undefined;
}

function authors(raw?: RawPerson | RawPerson[]): string[] {
  return [raw ?? []]
    .flat()
    .map((p) => (typeof p === "string" ? p : (p.name ?? "")).trim())
    .filter(Boolean);
}

function publication(raw: RawPublication, base: string): Publication | null {
  const downloads: Download[] = (raw.links ?? [])
    .filter((l) => l.href && rels(l).some((r) => FREE.has(r)))
    .filter((l) => mediaType(l.type) in BOOK_TYPES)
    .map((l) => ({
      href: absolute(l.href!, base),
      type: mediaType(l.type),
      label: downloadLabel(l.title, BOOK_TYPES[mediaType(l.type)]),
    }));
  if (downloads.length === 0) return null;
  const pictures = [...(raw.images ?? []), ...(raw.links ?? [])];
  const pick = (names: string[]) =>
    pictures.find((l) => l.href && rels(l).some((r) => names.includes(r)));
  // OPDS 2 images carry no rel: the first one is the cover.
  const image =
    pick(THUMBNAILS) ?? pick(IMAGES) ?? raw.images?.find((l) => l.href);
  const meta = raw.metadata ?? {};
  return {
    title: meta.title?.trim() || "Untitled",
    authors: authors(meta.author),
    ...optional(
      "summary",
      plainText(meta[SYMBOL.CONTENT]) ??
        plainText({ value: meta.description, type: "html" }),
    ),
    ...optional("cover", image?.href ? absolute(image.href, base) : undefined),
    downloads,
  };
}

/** The link's own title when it names the format ("EPUB3 (E-readers)"),
 *  else the format: the Internet Archive titles every link with its name. */
function downloadLabel(title: string | null | undefined, format: string) {
  const own = title?.trim();
  return own && own.toLowerCase().includes(format.toLowerCase()) ? own : format;
}

/** Leaves a key out instead of setting it to undefined. */
function optional<K extends string, V>(key: K, value: V | undefined) {
  return (value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>;
}

function searchOf(links: RawLink[], base: string): Search | undefined {
  const link = links.find((l) => l.href && rels(l).includes("search"));
  if (!link?.href) return undefined;
  if (mediaType(link.type) === "application/opensearchdescription+xml")
    return { kind: "openSearch", href: absolute(link.href, base) };
  // Templates keep their braces: URL parsing would escape them.
  const template = /^https?:/i.test(link.href)
    ? link.href
    : absolute(link.href, base).replace(/%7B/gi, "{").replace(/%7D/gi, "}");
  return { kind: "template", template };
}

/** Parses a feed fetched from `url` (after redirects). */
export function parseFeed(
  text: string,
  contentType: string,
  url: string,
): Feed {
  const raw = toRaw(text, contentType, url);
  const sections = [raw, ...(raw.groups ?? [])];
  const navigation: NavLink[] = [];
  const publications: Publication[] = [];
  let hidden = 0;
  for (const section of sections) {
    for (const nav of section.navigation ?? []) {
      if (!nav.href) continue;
      navigation.push({
        title: (nav.title ?? "").trim() || nav.href,
        href: absolute(nav.href, url),
        ...optional("summary", nav[SYMBOL.SUMMARY]?.trim() || undefined),
      });
    }
    for (const pub of section.publications ?? []) {
      const parsed = publication(pub, url);
      if (parsed) publications.push(parsed);
      else hidden++;
    }
  }
  const links = raw.links ?? [];
  const next = links.find((l) => l.href && rels(l).includes("next"));
  return {
    title: raw.metadata?.title?.trim() || "Catalog",
    navigation,
    publications,
    hidden,
    ...optional("next", next?.href ? absolute(next.href, url) : undefined),
    ...optional("search", searchOf(links, url)),
  };
}

/** Fills a search template: OPDS 2 (`{?query}`) or OpenSearch
 *  (`{searchTerms}`). Other parameters are left empty. */
export function fillTemplate(template: string, query: string): string {
  const value = encodeURIComponent(query);
  return template.replace(
    /\{([?&]?)([^}]+)\}/g,
    (_, op: string, names: string) => {
      const name = names.replace(/\?$/, "");
      const isQuery = name === "query" || name === "searchTerms";
      if (op) return isQuery ? `${op}${name}=${value}` : "";
      return isQuery ? value : "";
    },
  );
}
