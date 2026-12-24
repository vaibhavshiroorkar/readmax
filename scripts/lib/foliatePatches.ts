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
  // Each new size of a PDF page added a second copy of its text over the
  // first, so a selection or a search on the page met every word twice. Draw
  // the text apart and put it in place of the old one. The event tells the
  // search to mark the new text (src/reader/find/useFind.ts).
  {
    file: "pdf.js",
    original: "const container = doc.querySelector('.textLayer')",
    replacement:
      "const container = doc.querySelector('.textLayer').cloneNode(false)",
  },
  {
    file: "pdf.js",
    original:
      "container.onpointerup = () => container.classList.remove('selecting')",
    replacement:
      "container.onpointerup = () => container.classList.remove('selecting')\n    doc.querySelector('.textLayer').replaceWith(container)\n    window.dispatchEvent(new Event('readmax-pdf-text'))",
  },
  // The search reads a page's text without drawing the page.
  {
    file: "pdf.js",
    original: "        size: 1000,\n    }))",
    replacement:
      "        getText: async () => (await (await pdf.getPage(i + 1)).getTextContent()).items,\n        size: 1000,\n    }))",
  },
  // Match the archive scanner: ignore auxiliary files and accept upper-case extensions.
  {
    file: "comic-book.js",
    original: ".filter(name => exts.some(ext => name.endsWith(ext)))",
    replacement:
      ".filter(name => !name.startsWith('__MACOSX/') && !name.split('/').pop().startsWith('.') && exts.some(ext => name.toLowerCase().endsWith(ext)))",
  },
  // A jump to the other page of the spread on screen: in portrait foliate
  // showed that page but still said it was on the first one, so the page
  // number, the saved place and the bookmark icon were all wrong.
  {
    file: "fixed-layout.js",
    original: "            this.#render(side)\n            return\n        }",
    replacement:
      "            if (side !== this.#side) {\n                this.#side = side\n                this.#render()\n                this.#reportLocation(reason)\n            }\n            return\n        }",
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
  // The same rounding in scrolled text: a jump puts a line at the top edge, a
  // fraction of a pixel above it once rounded, and foliate then counted that
  // line as out of view. The place saved began a line late, and a bookmark
  // looked unset right after a jump to it.
  {
    file: "paginator.js",
    original: "this.start + this.#margin, this.end - this.#margin,",
    replacement: "this.start + this.#margin - 1, this.end - this.#margin,",
  },
  // The spot of a page with only a picture is a range without boxes. foliate
  // then moved nowhere: a jump to a bookmarked cover left a blank page. Go by
  // the element at the start of the range.
  {
    file: "paginator.js",
    original: "const makeRange = (doc, node, start, end = start) => {",
    replacement:
      "const anchorRects = anchor => {\n    const at = uncollapse(anchor)\n    const rects = at?.getClientRects?.()\n    if (!rects || rects.length || !at.startContainer) return rects\n    const { startContainer, startOffset } = at\n    const node = startContainer.childNodes[startOffset] ?? startContainer\n    const element = node.nodeType === 1 ? node : node.parentElement\n    return element ? [element.getBoundingClientRect()] : rects\n}\n\nconst makeRange = (doc, node, start, end = start) => {",
  },
  {
    file: "paginator.js",
    original: "const rects = uncollapse(anchor)?.getClientRects?.()",
    replacement: "const rects = anchorRects(anchor)",
  },
  // Two columns on request (layout.ts sets the attribute for One and Two
  // only). foliate used one whenever a single column could hold the page, and
  // did not lay the page out again for a new number.
  {
    file: "paginator.js",
    original:
      "const divisor = Math.min(maxColumnCount, Math.ceil(size / maxInlineSize))",
    replacement:
      "const asked = this.hasAttribute('max-column-count') && size >= 640\n        const divisor = Math.min(maxColumnCount, asked ? 2 : Math.ceil(size / maxInlineSize))",
  },
  {
    file: "paginator.js",
    original:
      "            case 'max-column-count':\n                this.#top.style.setProperty('--_' + name, value)\n                break\n            case 'max-inline-size':",
    replacement:
      "                this.#top.style.setProperty('--_' + name, value)\n                break\n            case 'max-column-count':\n            case 'max-inline-size':",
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
  // After every turn foliate measured each node to the end of the section to
  // find the visible text: 166 ms per turn for Alice on the emulator. Columns
  // read in document order, so once a node with a real box lies wholly past
  // the page (after some visible text), nothing later can be visible: stop
  // measuring. An empty box (display: none) maps past the page in a
  // right-to-left book, so it does not count. foliateVisibleRange.test.ts
  // checks the range matches foliate's on every page.
  {
    file: "paginator.js",
    original:
      "    const acceptNode = node => {\n        const name = node.localName?.toLowerCase()",
    replacement:
      "    let past = false\n    const isPast = (rect, left) => left > end && nodes.length > 0\n        && (rect.width > 0 || rect.height > 0)\n    const acceptNode = node => {\n        if (past) return FILTER_REJECT\n        const name = node.localName?.toLowerCase()",
  },
  {
    file: "paginator.js",
    original:
      "            const { left, right } = mapRect(node.getBoundingClientRect())\n            // no need to check child nodes if it's completely out of view",
    replacement:
      "            const rect = node.getBoundingClientRect()\n            const { left, right } = mapRect(rect)\n            if (isPast(rect, left)) past = true\n            // no need to check child nodes if it's completely out of view",
  },
  {
    file: "paginator.js",
    original:
      "            const { left, right } = mapRect(range.getBoundingClientRect())\n            // it's visible if any part of it is in view",
    replacement:
      "            const rect = range.getBoundingClientRect()\n            const { left, right } = mapRect(rect)\n            if (isPast(rect, left)) past = true\n            // it's visible if any part of it is in view",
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
