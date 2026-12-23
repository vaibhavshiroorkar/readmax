// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { addSource, readCatalogs, renameSource } from "../catalog/sources";
import { addSite, loadSites, renameSite } from "../internet/sites";
import { loadKept, saveKept } from "../library/kept";
import { loadSettings, saveSettings } from "../reader/settings/settings";
import { applyPrefs, isPrefKey, prefsSnapshot } from "./prefs";
import { stamp } from "./registers";

beforeEach(() => localStorage.clear());

describe("prefsSnapshot", () => {
  it("carries reader taste but not text size or tap zones", () => {
    saveSettings({ ...loadSettings(), font: "sans", fontSize: 140 });
    const snap = prefsSnapshot(localStorage);
    expect(snap["reader.font"]).toBe("sans");
    expect(snap).not.toHaveProperty("reader.fontSize");
    expect(snap).not.toHaveProperty("reader.tapZones");
    expect(snap).not.toHaveProperty("reader.margin");
  });

  it("carries look, library view, order, catalogs and sites", () => {
    localStorage.setItem("readmax.look", "dark");
    localStorage.setItem("readmax.librarySort.v2", "manual");
    localStorage.setItem(
      "readmax.libraryOrder",
      JSON.stringify({ all: ["h1", "h2"] }),
    );
    localStorage.setItem(
      "readmax.catalogs.v1",
      JSON.stringify({
        added: [{ id: "user-1", title: "F", url: "https://f/" }],
        hidden: ["archive"],
      }),
    );
    localStorage.setItem(
      "readmax.internet.sites.v1",
      JSON.stringify([{ id: "site-1", title: "S", url: "https://s/" }]),
    );
    const snap = prefsSnapshot(localStorage);
    expect(snap.look).toBe("dark");
    expect(snap["library.sort"]).toBe("manual");
    expect(snap["library.order.all"]).toEqual(["h1", "h2"]);
    expect(snap["catalog.added.user-1"]).toMatchObject({ title: "F" });
    expect(snap["catalog.hidden.archive"]).toBe(true);
    expect(snap["site.site-1"]).toMatchObject({ url: "https://s/" });
  });
});

describe("applyPrefs", () => {
  it("changes reader taste and keeps this device's text size", () => {
    saveSettings({ ...loadSettings(), fontSize: 140, font: "garamond" });
    applyPrefs(localStorage, { set: { "reader.font": "sans" }, remove: [] });
    const s = loadSettings();
    expect(s.font).toBe("sans");
    expect(s.fontSize).toBe(140);
  });

  it("ignores a reader value this version does not allow", () => {
    applyPrefs(localStorage, { set: { "reader.theme": "neon" }, remove: [] });
    expect(loadSettings().theme).toBe("light");
  });

  it("adds, updates and removes sites, keeping the local order", () => {
    localStorage.setItem(
      "readmax.internet.sites.v1",
      JSON.stringify([
        { id: "site-a", title: "A", url: "https://a/" },
        { id: "site-b", title: "B", url: "https://b/" },
        { id: "site-c", title: "C", url: "https://c/" },
      ]),
    );
    applyPrefs(localStorage, {
      set: {
        "site.site-b": { id: "site-b", title: "B2", url: "https://b/" },
        "site.site-d": { id: "site-d", title: "D", url: "https://d/" },
      },
      remove: ["site.site-a"],
    });
    expect(loadSites().map((s) => s.title)).toEqual(["B2", "C", "D"]);
  });

  it("carries a rename under the same key, as older versions expect", () => {
    const site = addSite(localStorage, "https://a.example/", "A");
    const feed = addSource(localStorage, "https://b.example/opds", "B");
    renameSite(localStorage, site.id, "Books");
    renameSource(localStorage, feed.id, "Shelf");
    const snap = prefsSnapshot(localStorage);
    expect(snap[`site.${site.id}`]).toEqual({ ...site, title: "Books" });
    expect(snap[`catalog.added.${feed.id}`]).toEqual({
      ...feed,
      title: "Shelf",
    });
  });

  it("hides and restores built-in catalogs", () => {
    applyPrefs(localStorage, {
      set: { "catalog.hidden.archive": true },
      remove: [],
    });
    expect(readCatalogs(localStorage).hidden).toEqual(["archive"]);
    applyPrefs(localStorage, { set: {}, remove: ["catalog.hidden.archive"] });
    expect(readCatalogs(localStorage).hidden).toEqual([]);
  });

  it("carries the duplicates kept on another device", () => {
    saveKept(["a+b"]);
    expect(prefsSnapshot(localStorage)["library.kept.a+b"]).toBe(true);
    applyPrefs(localStorage, { set: { "library.kept.c": true }, remove: [] });
    expect(loadKept()).toEqual(["a+b", "c"]);
    expect(isPrefKey("library.kept.c")).toBe(true);
  });

  it("round-trips: applying a snapshot to a fresh device reproduces it", () => {
    localStorage.setItem("readmax.look", "dark");
    localStorage.setItem("readmax.libraryOrder", JSON.stringify({ g: ["x"] }));
    saveSettings({ ...loadSettings(), theme: "sepia" });
    const snap = prefsSnapshot(localStorage);
    localStorage.clear();
    applyPrefs(localStorage, { set: snap, remove: [] });
    expect(prefsSnapshot(localStorage)).toEqual(snap);
  });

  it("returns only the keys it owns", () => {
    expect(isPrefKey("group.fiction")).toBe(false);
    expect(
      applyPrefs(localStorage, {
        set: { look: "dark", "group.x": {} },
        remove: [],
      }),
    ).toEqual(["look"]);
  });
});

describe("the progress label setting", () => {
  // The user (2026-12-21): "Show progress % (optionally disable)". The
  // choice syncs like the rest of the library view.
  it("goes out and comes back as library.showProgress", () => {
    localStorage.setItem("readmax.showProgress", "off");
    expect(prefsSnapshot(localStorage)["library.showProgress"]).toBe("off");
    localStorage.clear();
    applyPrefs(localStorage, {
      set: { "library.showProgress": "off" },
      remove: [],
    });
    expect(localStorage.getItem("readmax.showProgress")).toBe("off");
  });
});

describe("the book theme that follows the system", () => {
  const picks = { on: true, light: "sepia", dark: "black" } as const;
  const KEY = "reader.systemTheme";

  it("leaves reader.theme a name that older versions know", () => {
    saveSettings({ ...loadSettings(), theme: "sepia", systemTheme: picks });
    const snap = prefsSnapshot(localStorage);
    expect(snap["reader.theme"]).toBe("sepia");
    expect(snap[KEY]).toEqual(picks);
  });

  // The other device chose it while this one ran an older Readmax, which
  // kept the register but could not hold the value.
  it("is not switched off by a device that has just been updated", () => {
    const prev = { [KEY]: { v: picks, at: 5 } };
    const snap = prefsSnapshot(localStorage);
    // What it held before the update: everything but the new key.
    const seen = { ...snap };
    delete seen[KEY];
    expect(stamp(prev, seen, snap, 9, () => true)[KEY]).toEqual(prev[KEY]);
  });

  it("goes back to one theme when another device resets its settings", () => {
    saveSettings({ ...loadSettings(), theme: "dark", systemTheme: picks });
    applyPrefs(localStorage, { set: {}, remove: [KEY] });
    expect(loadSettings()).toMatchObject({ theme: "dark", systemTheme: null });
  });

  it("does not carry the screen's orientation", () => {
    saveSettings({ ...loadSettings(), orientation: "landscape" });
    expect(prefsSnapshot(localStorage)).not.toHaveProperty(
      "reader.orientation",
    );
  });
});
