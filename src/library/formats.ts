// The book formats Readmax opens, by file extension. Rust keeps the same
// list as BOOK_FORMATS (src-tauri/src/books/mod.rs); change both together.

/** MIME type for each format. foliate-js tells FB2 and FBZ apart by it. */
export const MIME_TYPES: Record<string, string> = {
  epub: "application/epub+zip",
  pdf: "application/pdf",
  cbz: "application/vnd.comicbook+zip",
  mobi: "application/x-mobipocket-ebook",
  azw: "application/vnd.amazon.ebook",
  azw3: "application/vnd.amazon.ebook",
  fb2: "application/x-fictionbook+xml",
  fbz: "application/x-zip-compressed-fb2",
};

export const BOOK_FORMATS = Object.keys(MIME_TYPES);

/** The formats as people name them, for messages. */
export const FORMAT_NAMES = "EPUB, PDF, CBZ, MOBI, AZW3 and FB2";
