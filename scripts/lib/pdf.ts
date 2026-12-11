// Minimal PDF writer for generated test books: text pages in Helvetica (not
// embedded, so PDF.js must load its standard font data) and an outline.

export interface PdfPage {
  heading: string;
  lines: string[];
}

const escapeText = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

function pageContent(page: PdfPage): string {
  const ops = [
    "BT",
    "/F1 28 Tf",
    "72 720 Td",
    `(${escapeText(page.heading)}) Tj`,
    "/F1 12 Tf",
    "0 -40 Td",
    "16 TL",
    ...page.lines.map((line) => `(${escapeText(line)}) '`),
    "ET",
  ];
  return ops.join("\n");
}

/**
 * Object layout: 1 catalog, 2 page tree, 3 font, 4 outline root, then per page
 * i: page object, content stream, outline item.
 */
export function buildPdf(title: string, pages: PdfPage[]): Uint8Array {
  const pageObj = (i: number) => 5 + i * 3;
  const contentObj = (i: number) => 6 + i * 3;
  const outlineObj = (i: number) => 7 + i * 3;
  const n = pages.length;

  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R /Outlines 4 0 R /PageMode /UseOutlines >>`;
  objects[2] = `<< /Type /Pages /Count ${n} /Kids [${pages
    .map((_, i) => `${pageObj(i)} 0 R`)
    .join(" ")}] >>`;
  objects[3] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  objects[4] = `<< /Type /Outlines /First ${outlineObj(0)} 0 R /Last ${outlineObj(n - 1)} 0 R /Count ${n} >>`;
  pages.forEach((page, i) => {
    const stream = pageContent(page);
    objects[pageObj(i)] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObj(i)} 0 R >>`;
    objects[contentObj(i)] =
      `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`;
    const links = [
      i > 0 ? `/Prev ${outlineObj(i - 1)} 0 R` : "",
      i < n - 1 ? `/Next ${outlineObj(i + 1)} 0 R` : "",
    ].join(" ");
    objects[outlineObj(i)] =
      `<< /Title (${escapeText(page.heading)}) /Parent 4 0 R ${links} ` +
      `/Dest [${pageObj(i)} 0 R /Fit] >>`;
  });

  let out = `%PDF-1.7\n%\xE2\xE3\xCF\xD3\n`;
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(out, "latin1");
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++)
    out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out +=
    `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info << /Title (${escapeText(title)}) >> >>\n` +
    `startxref\n${xrefAt}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}
