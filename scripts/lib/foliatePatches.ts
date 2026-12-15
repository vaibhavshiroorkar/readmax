/**
 * One-line rewrites of foliate-js, applied at build time. foliate-js is a
 * pinned submodule with no npm release, so it stays unmodified on disk. Each
 * patch fails the build if upstream changes the line it replaces.
 */
export interface FoliatePatch {
  /** File inside vendor/foliate-js. */
  file: string;
  original: string;
  replacement: string;
}

export const FOLIATE_PATCHES: readonly FoliatePatch[] = [
  // Vite cannot bundle `new URL(..., import.meta.url)` for these files, so
  // point at public/pdfjs/, which scripts/assets/copy-pdfjs.ts fills.
  {
    file: "pdf.js",
    original:
      "const pdfjsPath = path => new URL(`vendor/pdfjs/${path}`, import.meta.url).toString()",
    replacement:
      "const pdfjsPath = path => new URL(`pdfjs/${path}`, document.baseURI).toString()",
  },
  // Thumbnail the first PDF page at cover size even when the page is huge.
  {
    file: "pdf.js",
    original:
      "const viewport = page.getViewport({ scale: 1 })\n    if (getImageBlob) {",
    replacement:
      "const natural = page.getViewport({ scale: 1 })\n    const viewport = getImageBlob ? page.getViewport({ scale: Math.min(1, 360 / natural.width, 1080 / natural.height) }) : natural\n    if (getImageBlob) {",
  },
  {
    file: "pdf.js",
    original: "        isEvalSupported: false,",
    replacement: "        isEvalSupported: false,\n        useWasm: false,",
  },
  // Match the archive scanner: ignore auxiliary files and accept upper-case extensions.
  {
    file: "comic-book.js",
    original: ".filter(name => exts.some(ext => name.endsWith(ext)))",
    replacement:
      ".filter(name => !name.startsWith('__MACOSX/') && !name.split('/').pop().startsWith('.') && exts.some(ext => name.toLowerCase().endsWith(ext)))",
  },
  // The WebView rounds scrollLeft to device pixels, so a page offset such as
  // 386.75 reads back as 386.667 and never equals the target. The snap that
  // follows every touch then animated "back" to the page it was on, and after
  // a tap turn it finished last and undid the turn (measured on Android).
  {
    file: "paginator.js",
    original: "if (element[scrollProp] === offset) {",
    replacement: "if (Math.abs(element[scrollProp] - offset) < 1) {",
  },
  // An `overflow: hidden` scroller is not composited, so every frame of a
  // page turn repainted and re-rastered the whole page: about 440 raster
  // jobs per 5 swipes on the emulator, against 70 with a scrolling layer
  // (DECISIONS.md, "smoothness pass"). foliate still moves it by scrollLeft.
  {
    file: "paginator.js",
    original:
      "#container {\n            grid-column: 2 / 5;\n            grid-row: 2;\n            overflow: hidden;\n        }",
    replacement:
      "#container {\n            grid-column: 2 / 5;\n            grid-row: 2;\n            overflow: auto;\n            scrollbar-width: none;\n            overscroll-behavior: none;\n        }",
  },
  // A scrollable #container would follow a touchpad's sideways swipe and
  // leave the page half turned. Touch is already held by foliate's touchmove.
  {
    file: "paginator.js",
    original: "const opts = { passive: false }",
    replacement:
      "const opts = { passive: false }\n        const holdWheel = e => { if (!this.scrolled && e.deltaX) e.preventDefault() }\n        this.addEventListener('wheel', holdWheel, opts)\n        this.addEventListener('load', ({ detail: { doc } }) => doc.addEventListener('wheel', holdWheel, opts))",
  },
  // A scrollable #container also follows the browser's own scrolls: a
  // selection drag held at the edge ran the strip 13 pages and left it
  // between two. Remember each offset foliate writes; in paginated mode, put
  // any other scroll back. The scroll event runs before paint, so nothing shows.
  {
    file: "paginator.js",
    original: "this.#container = this.#root.getElementById('container')",
    replacement:
      "this.#container = this.#root.getElementById('container')\n        const strip = this.#container, placed = {}\n        for (const prop of ['scrollLeft', 'scrollTop']) {\n            const native = Object.getOwnPropertyDescriptor(Element.prototype, prop)\n            Object.defineProperty(strip, prop, {\n                configurable: true,\n                get: () => native.get.call(strip),\n                set: v => { native.set.call(strip, v); placed[prop] = native.get.call(strip) },\n            })\n        }\n        strip.addEventListener('scroll', () => {\n            if (this.scrolled) return\n            for (const prop in placed)\n                if (Math.abs(strip[prop] - placed[prop]) >= 1) strip[prop] = placed[prop]\n        })",
  },
];

/** The patched source of a foliate-js module, or null for any other file. */
export function patchFoliate(id: string, code: string): string | null {
  const path = id.replaceAll("\\", "/");
  const patches = FOLIATE_PATCHES.filter((p) =>
    path.endsWith(`vendor/foliate-js/${p.file}`),
  );
  if (patches.length === 0) return null;
  let out = code.replaceAll("\r\n", "\n");
  for (const p of patches) {
    if (!out.includes(p.original))
      throw new Error(
        `foliate-js ${p.file} changed: update its patch in scripts/lib/foliatePatches.ts`,
      );
    out = out.replace(p.original, p.replacement);
  }
  return out;
}
