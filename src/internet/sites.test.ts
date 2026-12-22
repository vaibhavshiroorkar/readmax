import { describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../util/memoryStorage";
import { addSite, loadSites, removeSite, renameSite } from "./sites";

const logged = vi.hoisted(() => [] as string[]);
vi.mock("../util/log", () => ({
  logFailure: (tag: string, e: unknown) => {
    logged.push(tag);
    return String(e);
  },
}));

describe("saved sites", () => {
  it("starts empty: Readmax ships no sites", () => {
    expect(loadSites(memoryStorage())).toEqual([]);
  });

  it("adds a site with a name, or the host when none is given", () => {
    const store = memoryStorage();
    addSite(store, "https://www.gutenberg.org/", "Gutenberg");
    addSite(store, "https://example.org/books", " ");
    expect(loadSites(store).map((s) => [s.title, s.url])).toEqual([
      ["Gutenberg", "https://www.gutenberg.org/"],
      ["example.org", "https://example.org/books"],
    ]);
  });

  it("takes a bare host as https", () => {
    const store = memoryStorage();
    expect(addSite(store, "example.org", "").url).toBe("https://example.org/");
  });

  it("refuses links that are not web pages", () => {
    const store = memoryStorage();
    for (const link of [
      "file:///C:/Windows",
      "javascript:alert(1)",
      "",
      "http://",
    ])
      expect(() => addSite(store, link, "")).toThrow(/web link/);
    expect(loadSites(store)).toEqual([]);
  });

  it("refuses the same site twice", () => {
    const store = memoryStorage();
    addSite(store, "https://example.org", "");
    expect(() => addSite(store, "https://example.org/", "Again")).toThrow(
      /already/,
    );
  });

  it("removes a site", () => {
    const store = memoryStorage();
    const a = addSite(store, "https://a.example", "");
    addSite(store, "https://b.example", "");
    removeSite(store, a.id);
    expect(loadSites(store).map((s) => s.title)).toEqual(["b.example"]);
  });

  it("renames a site in place; a blank name goes back to the host", () => {
    const store = memoryStorage();
    const a = addSite(store, "https://a.example", "A");
    addSite(store, "https://b.example", "B");
    renameSite(store, a.id, " Books ");
    expect(loadSites(store)[0]).toEqual({ ...a, title: "Books" });
    expect(loadSites(store)[1].title).toBe("B");
    renameSite(store, a.id, " ");
    expect(loadSites(store)[0].title).toBe("a.example");
  });

  it("starts over when the saved list is unreadable", () => {
    const store = memoryStorage();
    store.setItem("readmax.internet.sites.v1", "{not json");
    expect(loadSites(store)).toEqual([]);
    expect(logged).toContain("INTERNET saved sites unreadable, starting over");
  });
});
