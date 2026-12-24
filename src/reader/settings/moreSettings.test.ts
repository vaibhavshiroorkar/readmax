// The options added with the Settings page's categories (0.4.11).
import { describe, expect, it } from "vitest";
import {
  bookCss,
  OPTIONAL_ATTRIBUTES,
  pageFilter,
  rendererAttributes,
} from "../engine/layout";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";
import { tapAction } from "../engine/taps";
import { TASTE } from "../../sync/prefs";

const css = (patch: Partial<typeof DEFAULT_SETTINGS>) =>
  bookCss({ ...DEFAULT_SETTINGS, ...patch }, "http://app");

describe("new reader settings", () => {
  it("follow the phone until an orientation is picked", () => {
    expect(parseSettings({}).orientation).toBe("auto");
    expect(parseSettings({ orientation: "landscape" }).orientation).toBe(
      "landscape",
    );
    expect(parseSettings({ orientation: "upside" }).orientation).toBe("auto");
  });

  it("let the text grow to 300% and no further", () => {
    expect(parseSettings({ fontSize: 300 }).fontSize).toBe(300);
    expect(parseSettings({ fontSize: 310 }).fontSize).toBe(300);
  });

  it("break a word wider than the screen instead of cutting it off", () => {
    expect(css({ flow: "scrolled", fontSize: 300 })).toContain(
      "overflow-wrap: break-word",
    );
  });

  it("let the width decide the columns until a number is picked", () => {
    const attrs = (columns: unknown) =>
      rendererAttributes(parseSettings({ columns }), false, false);
    expect(attrs(undefined)).not.toHaveProperty("max-column-count");
    expect(attrs("three")).not.toHaveProperty("max-column-count");
    expect(attrs("one")).toHaveProperty("max-column-count", "1");
    expect(attrs("two")).toHaveProperty("max-column-count", "2");
    // Going back to Auto has to take the attribute away.
    expect(OPTIONAL_ATTRIBUTES).toContain("max-column-count");
  });

  it("darken PDF pages only when asked, with a dark theme, in a PDF", () => {
    const off = parseSettings({ theme: "dark" });
    const on = parseSettings({ theme: "dark", darkPages: true });
    expect(pageFilter(off, "dark", "pdf")).toBe("none");
    expect(pageFilter(on, "dark", "pdf")).toContain("invert");
    expect(pageFilter(on, "black", "pdf")).toContain("invert");
    expect(pageFilter(on, "sepia", "pdf")).toBe("none");
    expect(pageFilter(on, "dark", "cbz")).toBe("none");
  });

  it("keep columns and dark pages on this device", () => {
    expect(TASTE).not.toContain("columns");
    expect(TASTE).not.toContain("darkPages");
  });

  it("default to leaving the book's own paragraphs alone", () => {
    const s = parseSettings({});
    expect(s.indent).toBe("book");
    expect(s.paragraphSpacing).toBe("book");
    expect(s.wordSpacing).toBe(0);
    expect(s.letterSpacing).toBe(0);
    expect(s.fontWeight).toBe(400);
    expect(s.animate).toBe(true);
    expect(s.tapZones).toBe("sides");
    expect(s.keepAwake).toBe(true);
    const out = css({});
    expect(out).not.toContain("text-indent");
    expect(out).not.toContain("margin-block");
    expect(out).not.toContain("letter-spacing");
    expect(out).not.toContain("word-spacing");
    expect(out).not.toContain("font-weight");
  });

  it("replace bad values with defaults", () => {
    const s = parseSettings({
      indent: "huge",
      paragraphSpacing: 3,
      wordSpacing: 900,
      letterSpacing: -5,
      fontWeight: 450,
      tapZones: "everywhere",
      statusClock: "yes",
    });
    expect(s.indent).toBe("book");
    expect(s.paragraphSpacing).toBe("book");
    expect(s.wordSpacing).toBe(50);
    expect(s.letterSpacing).toBe(0);
    expect(s.fontWeight).toBe(400);
    expect(s.tapZones).toBe("sides");
    expect(s.statusClock).toBe(false);
  });

  it("keep hyphenation as it was for settings saved before it had a switch", () => {
    expect(parseSettings({ justify: false }).hyphenate).toBe(false);
    expect(parseSettings({ justify: true }).hyphenate).toBe(true);
    expect(parseSettings({ justify: true, hyphenate: false }).hyphenate).toBe(
      false,
    );
  });

  it("write paragraph indent and spacing", () => {
    expect(css({ indent: "none" })).toMatch(/text-indent: 0 !important/);
    expect(css({ indent: "indent" })).toMatch(/text-indent: 1.5em !important/);
    expect(css({ paragraphSpacing: "none" })).toMatch(
      /margin-block: 0 !important/,
    );
    expect(css({ paragraphSpacing: "large" })).toMatch(
      /margin-block: 1em !important/,
    );
  });

  it("write word and letter spacing in em", () => {
    const out = css({ wordSpacing: 20, letterSpacing: 5 });
    expect(out).toMatch(/word-spacing: 0.2em !important/);
    expect(out).toMatch(/letter-spacing: 0.05em !important/);
  });

  it("hyphenate only when the switch is on", () => {
    expect(css({ justify: true, hyphenate: false })).toMatch(/hyphens: manual/);
    expect(css({ justify: false, hyphenate: true })).toMatch(/hyphens: auto/);
  });

  it("set a heavier text weight", () => {
    expect(css({ fontWeight: 500 })).toMatch(/font-weight: 500/);
  });

  it("slide pages only when the animation is on", () => {
    const on = rendererAttributes(DEFAULT_SETTINGS, false, true);
    const off = rendererAttributes(
      { ...DEFAULT_SETTINGS, animate: false },
      false,
      true,
    );
    expect(on).toHaveProperty("animated");
    expect(off).not.toHaveProperty("animated");
  });
});

describe("tapAction", () => {
  it("turns back on the left and forward on the right by default", () => {
    expect(tapAction("left", "sides")).toBe("left");
    expect(tapAction("right", "sides")).toBe("right");
    expect(tapAction("middle", "sides")).toBe("bars");
  });

  it("turns forward on both sides for one-handed reading", () => {
    expect(tapAction("left", "forward")).toBe("next");
    expect(tapAction("right", "forward")).toBe("next");
    expect(tapAction("middle", "forward")).toBe("bars");
  });

  it("only shows the bars when taps are off", () => {
    expect(tapAction("left", "off")).toBe("bars");
    expect(tapAction("right", "off")).toBe("bars");
  });
});
