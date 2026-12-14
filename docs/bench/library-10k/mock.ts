// Throwaway benchmark, not part of the app: runs the real library screen over
// a generated 10,000-book library by faking Tauri's IPC. ?cv=1 adds the CSS
// content-visibility variant; ?n=<count> changes the library size.
const query = new URLSearchParams(location.search);
const count = Number(query.get("n") ?? 10_000);
const hex = (i: number) => i.toString(16).padStart(32, "0");

const books = Array.from({ length: count }, (_, i) => ({
  hash: hex(i),
  path: `D:/Books/Author ${i % 1200}/book-${i}.epub`,
  fileName: `book-${i}.epub`,
  title: `The Long Title of Book Number ${i}`,
  author: `Author ${i % 1200}`,
  format: "epub",
  series: i % 3 ? `Series ${i % 600}` : null,
  seriesIndex: i % 12,
  seriesSource: null,
  pageCount: null,
  coverVersion: 1,
  customCoverVersion: null,
  addedAt: i,
  lastOpened: i % 10 ? 0 : i,
  copies: 1,
  progress: i % 4 ? null : 0.4,
  shelves: i % 2 ? [1 + (i % 40)] : [],
  tags: i % 5 ? [] : ["fantasy", "fiction"],
}));
const payload = JSON.stringify(books);
const shelves = Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  name: `Group ${i + 1}`,
  createdAt: 0,
  position: null,
}));

const replies: Record<string, () => unknown> = {
  library_books: () => JSON.parse(payload),
  list_shelves: () => shelves,
  library_folders: () => [
    { id: 1, path: "D:/Books", addedAt: 0, lastScanAt: 0, books: count },
  ],
  covers_dir: () => ({ cached: "covers", custom: "" }),
  covers_to_render: () => [],
  "plugin:app|version": () => "0.0.0",
  list_fonts: () => [],
};

// Event callbacks by id, and the id listening to each event, so rescan()
// can fire "library:scanned" as a finished folder scan would.
const callbacks = new Map<number, (e: unknown) => void>();
const listeners = new Map<string, number[]>();
let nextId = 1;

Object.assign(window, {
  __TAURI_INTERNALS__: {
    invoke: async (command: string, args?: Record<string, unknown>) => {
      if (command === "plugin:event|listen") {
        const event = String(args?.event);
        listeners.set(event, [
          ...(listeners.get(event) ?? []),
          Number(args?.handler),
        ]);
        return Number(args?.handler);
      }
      return replies[command]?.() ?? null;
    },
    transformCallback: (cb: (e: unknown) => void) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    },
    // A unique URL per book, so each cover is its own image to the browser.
    convertFileSrc: (path: string) => {
      const n = parseInt(path.slice(-36, -4), 16);
      return `/bench-covers/${n % 20}.jpg?book=${n}`;
    },
    metadata: { currentWindow: { label: "main" }, currentWebview: {} },
  },
});
if (query.has("cv")) {
  const style = document.createElement("style");
  style.textContent =
    ".grid > li { content-visibility: auto; contain-intrinsic-size: auto 17rem; }";
  document.head.append(style);
}
void import("../../../src/main.tsx");

// Measurements, run from the console: await bench()
const frame = () =>
  new Promise<number>((r) => requestAnimationFrame((t) => r(t)));
/** Until the next frame has been laid out and painted. */
const painted = async () => {
  await frame();
  await new Promise((r) => setTimeout(r, 0));
};
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

let firstGrid = 0;
new MutationObserver((_, observer) => {
  if (!document.querySelector("li.book")) return;
  observer.disconnect();
  void painted().then(() => (firstGrid = performance.now()));
}).observe(document.documentElement, { childList: true, subtree: true });

async function type(value: string): Promise<number> {
  const input = document.querySelector<HTMLInputElement>(
    ".search-field input",
  )!;
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )!.set!;
  const start = performance.now();
  set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await painted();
  return Math.round(performance.now() - start);
}

async function scroll(steps: number, by: number) {
  const gaps: number[] = [];
  const box = [...document.querySelectorAll<HTMLElement>("*")].find(
    (e) =>
      e.scrollHeight > e.clientHeight + 1000 &&
      /auto|scroll/.test(getComputedStyle(e).overflowY),
  );
  const target = box ?? document.scrollingElement!;
  let last = await frame();
  for (let i = 0; i < steps; i++) {
    target.scrollTop += by;
    const now = await frame();
    gaps.push(now - last);
    last = now;
  }
  return {
    medianMs: Math.round(median(gaps)),
    worstMs: Math.round(Math.max(...gaps)),
    late: gaps.filter((g) => g > 25).length + "/" + steps,
  };
}

async function bench() {
  const start = performance.now();
  JSON.parse(payload);
  const parseMs = Math.round(performance.now() - start);
  const keys = [];
  for (const q of ["b", "bo", "book 12", "book 123", ""])
    keys.push({ q, ms: await type(q) });
  const flings = await scroll(120, 250);
  const jumps = await scroll(20, 20_000);
  return {
    books: count,
    cv: query.has("cv"),
    firstGridMs: Math.round(firstGrid),
    nodes: document.getElementsByTagName("*").length,
    payloadKiB: Math.round(payload.length / 1024),
    parseMs,
    keys,
    flings,
    jumps,
    heapMiB: Math.round(
      ((performance as { memory?: { usedJSHeapSize: number } }).memory
        ?.usedJSHeapSize ?? 0) /
        2 ** 20,
    ),
    imagesLoaded: performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("bench-covers")).length,
  };
}
/** One library reload, as after a scan or (before 0.4.25) after every drawn
 *  cover: from the event to the next painted frame. Median of `runs`. */
async function reload(runs = 7) {
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    await painted();
    const start = performance.now();
    for (const id of listeners.get("library:scanned") ?? [])
      callbacks.get(id)?.({
        event: "library:scanned",
        id,
        payload: { folderId: 1, report: null },
      });
    await new Promise((r) => setTimeout(r, 0));
    await painted();
    await painted();
    times.push(performance.now() - start);
  }
  return { books: count, reloadMs: Math.round(median(times)) };
}
Object.assign(window, { bench, reload });
