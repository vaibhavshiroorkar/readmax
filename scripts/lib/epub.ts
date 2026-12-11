// Minimal EPUB 3 writer for generated test books. Output is byte-for-byte
// repeatable: fixed timestamps, fixed entry order.
import { strToU8, zipSync, type Zippable } from "fflate";

export interface EpubChapter {
  title: string;
  /** XHTML placed inside <body>, after the chapter heading. */
  body: string;
  /** Extra elements for <head>, such as <script> tags. */
  head?: string;
}

export interface EpubSpec {
  identifier: string;
  title: string;
  author: string;
  chapters: EpubChapter[];
  css?: string;
  /** Extra files under OEBPS/, listed in the manifest. */
  resources?: {
    href: string;
    mediaType: string;
    data: string | Uint8Array;
    /** Manifest properties, such as "cover-image". */
    properties?: string;
  }[];
  /** Marks chapters as scripted content (EPUB 3 "scripted" property). */
  scripted?: boolean;
  /** Written as Calibre series tags, which ReadMax reads for series. */
  series?: { name: string; index: number };
}

export const FIXED_DATE = new Date("2026-01-01T00:00:00Z");

const pad = (n: number) => String(n).padStart(2, "0");
export const chapterFile = (n: number) => `chapter-${pad(n)}.xhtml`;

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function chapterXhtml(chapter: EpubChapter): string {
  const title = escapeXml(chapter.title);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en">
  <head>
    <title>${title}</title>
    <link rel="stylesheet" type="text/css" href="style.css"/>
${chapter.head ?? ""}
  </head>
  <body>
    <h1>${title}</h1>
${chapter.body}
  </body>
</html>
`;
}

function navXhtml(chapters: EpubChapter[]): string {
  const items = chapters
    .map(
      (c, i) =>
        `        <li><a href="${chapterFile(i + 1)}">${escapeXml(c.title)}</a></li>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
  <head><title>Contents</title></head>
  <body>
    <nav epub:type="toc" id="toc">
      <h1>Contents</h1>
      <ol>
${items}
      </ol>
    </nav>
  </body>
</html>
`;
}

function packageOpf(spec: EpubSpec): string {
  const props = spec.scripted ? ' properties="scripted"' : "";
  const chapters = spec.chapters.map(
    (_, i) =>
      `    <item id="ch${pad(i + 1)}" href="${chapterFile(i + 1)}" media-type="application/xhtml+xml"${props}/>`,
  );
  const resources = (spec.resources ?? []).map(
    (r, i) =>
      `    <item id="res${i}" href="${r.href}" media-type="${r.mediaType}"${r.properties ? ` properties="${r.properties}"` : ""}/>`,
  );
  const spine = spec.chapters
    .map((_, i) => `    <itemref idref="ch${pad(i + 1)}"/>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${escapeXml(spec.identifier)}</dc:identifier>
    <dc:title>${escapeXml(spec.title)}</dc:title>
    <dc:creator>${escapeXml(spec.author)}</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
${spec.series ? `    <meta name="calibre:series" content="${escapeXml(spec.series.name)}"/>\n    <meta name="calibre:series_index" content="${spec.series.index}"/>\n` : ""}  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
${[...chapters, ...resources].join("\n")}
  </manifest>
  <spine>
${spine}
  </spine>
</package>
`;
}

const CONTAINER_XML = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

export function buildEpub(spec: EpubSpec): Uint8Array {
  const files: Zippable = {
    // EPUB rule: "mimetype" must be the first entry and stored uncompressed.
    mimetype: [
      strToU8("application/epub+zip"),
      { level: 0, mtime: FIXED_DATE },
    ],
    "META-INF/container.xml": strToU8(CONTAINER_XML),
    "OEBPS/package.opf": strToU8(packageOpf(spec)),
    "OEBPS/nav.xhtml": strToU8(navXhtml(spec.chapters)),
    "OEBPS/style.css": strToU8(spec.css ?? ""),
  };
  spec.chapters.forEach((chapter, i) => {
    files[`OEBPS/${chapterFile(i + 1)}`] = strToU8(chapterXhtml(chapter));
  });
  for (const r of spec.resources ?? [])
    files[`OEBPS/${r.href}`] =
      typeof r.data === "string" ? strToU8(r.data) : r.data;
  return zipSync(files, { level: 6, mtime: FIXED_DATE });
}
