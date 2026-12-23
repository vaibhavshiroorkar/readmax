import { beforeEach, describe, expect, it, vi } from "vitest";

const saved: string[] = [];
vi.mock("./library", () => ({
  coversToRender: vi.fn(async () => ["a", "b", "c", "d", "e"]),
  markNoCover: vi.fn(async () => {}),
  saveCover: vi.fn(async (hash: string) => {
    saved.push(hash);
  }),
}));
vi.mock("./books", () => ({
  readBook: vi.fn(async () => new ArrayBuffer(0)),
  toFile: vi.fn(() => new File([], "x.pdf")),
}));
vi.mock("foliate-js/view.js", () => ({
  makeBook: vi.fn(async () => ({
    getCover: async () => new Blob(["png"]),
    destroy: async () => {},
  })),
}));

const { renderCovers } = await import("./renderCovers");
const { markNoCover } = await import("./library");
const map = Map.prototype as { getOrInsertComputed?: unknown };
const entry = (hash: string) =>
  [hash, { hash, format: "pdf" }] as [string, never];

describe("renderCovers", () => {
  beforeEach(() => {
    saved.length = 0;
    // The newest thing PDF.js needs; Node may not have it.
    map.getOrInsertComputed ??= () => undefined;
  });

  // On such a WebView PDF.js can hang, which stopped every cover after it.
  // The PDF is not marked either, so an update of the WebView draws it.
  it("leaves PDFs for later on a WebView too old for them", async () => {
    delete map.getOrInsertComputed;
    const books = new Map([
      entry("a"),
      ["b", { hash: "b", format: "mobi" }] as [string, never],
    ]);
    vi.stubGlobal("URL", { createObjectURL: () => "", revokeObjectURL() {} });
    vi.stubGlobal(
      "Image",
      class {
        decode = async () => {};
      },
    );
    await renderCovers(books, vi.fn());
    vi.unstubAllGlobals();
    expect(saved).toEqual([]);
    expect(vi.mocked(markNoCover).mock.calls).toEqual([["b"]]);
  });

  // Each notice reloads the whole library and redraws the grid, so a pass
  // that drew one notice per cover made the app crawl (0.4.24).
  it("tells the library once for a quick pass, not once per cover", async () => {
    const onCover = vi.fn();
    const books = new Map(["a", "b", "c", "d", "e"].map(entry));
    await renderCovers(books, onCover);
    expect(saved).toEqual(["a", "b", "c", "d", "e"]);
    expect(onCover).toHaveBeenCalledTimes(1);
  });

  it("tells the library now and then during a long pass", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (now += 1500));
    const onCover = vi.fn();
    const books = new Map(["a", "b", "c", "d", "e"].map(entry));
    await renderCovers(books, onCover);
    // Covers at 1.5 s steps, a notice at most every 2 s, and one at the end.
    expect(onCover.mock.calls.length).toBeGreaterThan(1);
    expect(onCover.mock.calls.length).toBeLessThan(5);
    vi.restoreAllMocks();
  });
});
