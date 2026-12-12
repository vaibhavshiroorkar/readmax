import { describe, expect, it, vi } from "vitest";
import {
  addSource,
  hiddenBuiltIns,
  loadSources,
  removeSource,
  restoreBuiltIns,
} from "./sources";

// The app log goes through Tauri, which tests do not have.
const logged = vi.hoisted(() => [] as string[]);
vi.mock("../util/log", () => ({
  logFailure: (tag: string, e: unknown) => {
    logged.push(tag);
    return String(e);
  },
}));

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

describe("catalog sources", () => {
  it("starts with Project Gutenberg and the Internet Archive", () => {
    expect(loadSources(memory()).map((s) => s.title)).toEqual([
      "Project Gutenberg",
      "Internet Archive",
    ]);
  });

  it("adds a feed the user types, named after its host", () => {
    const store = memory();
    const added = addSource(store, "  http://192.168.1.5:8080/opds ", "");
    expect(added.title).toBe("192.168.1.5:8080");
    const all = loadSources(store);
    expect(all[all.length - 1]).toEqual(added);
    expect(addSource(store, "https://x.org/feed", "My server").title).toBe(
      "My server",
    );
  });

  it("refuses links that are not web feeds", () => {
    const store = memory();
    expect(() => addSource(store, "file:///C:/books", "x")).toThrow(/web/);
    expect(() => addSource(store, "not a link", "x")).toThrow(/web/);
    expect(() =>
      addSource(store, "https://www.gutenberg.org/ebooks.opds/", "x"),
    ).toThrow(/already/);
  });

  it("removes added feeds and hides built-in ones", () => {
    const store = memory();
    const added = addSource(store, "https://x.org/feed", "X");
    removeSource(store, added.id);
    removeSource(store, "gutenberg");
    expect(loadSources(store).map((s) => s.id)).toEqual(["archive"]);
  });

  it("brings hidden built-in catalogs back, with their search", () => {
    const store = memory();
    removeSource(store, "gutenberg");
    expect(hiddenBuiltIns(store).map((s) => s.title)).toEqual([
      "Project Gutenberg",
    ]);
    restoreBuiltIns(store);
    expect(hiddenBuiltIns(store)).toEqual([]);
    expect(loadSources(store)[0].search).toContain("{searchTerms}");
  });

  it("survives a damaged saved list", () => {
    const store = memory();
    store.setItem("readmax.catalogs.v1", "{not json");
    expect(loadSources(store)).toHaveLength(2);
    expect(logged).toEqual(["CATALOGS saved list unreadable, starting over"]);
  });
});
