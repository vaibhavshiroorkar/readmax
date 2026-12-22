import { describe, expect, it } from "vitest";
import { bookCss, OPTIONAL_ATTRIBUTES, rendererAttributes } from "./layout";
import { cssFamily, faceName, type FontFile } from "../settings/userFonts";
import {
  fractionOf,
  placeAt,
  snippetOf,
  toInitTarget,
  toLocator,
} from "./locator";
import { formatAuthors, fromLanguageMap, realTitle } from "./metadata";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  parseSettings,
  RANGES,
} from "../settings/settings";
import { jumpTo } from "./navigate";
import { swipeTurned, tapZone } from "./taps";
import { THEMES } from "../settings/themes";

describe("parseSettings", () => {
  it("returns defaults for garbage", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("x")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid fields, replaces invalid ones and clamps numbers", () => {
    const s = parseSettings({
      theme: "dark",
      flow: "sideways",
      fontSize: 999,
      lineHeight: Number.NaN,
      justify: false,
    });
    expect(s.theme).toBe("dark");
    expect(s.flow).toBe(DEFAULT_SETTINGS.flow);
    expect(s.fontSize).toBe(RANGES.fontSize[1]);
    expect(s.lineHeight).toBe(DEFAULT_SETTINGS.lineHeight);
    expect(s.justify).toBe(false);
  });
});

describe("layout", () => {
  it("gives reflowable and fixed-layout renderers different attributes", () => {
    expect(rendererAttributes(DEFAULT_SETTINGS, false, false)).toEqual({
      flow: "paginated",
      gap: "6%",
      "max-inline-size": "720px",
    });
    expect(rendererAttributes(DEFAULT_SETTINGS, true, true)).toEqual({
      zoom: "fit-page",
    });
  });

  it("slides pages only when motion is on", () => {
    expect(rendererAttributes(DEFAULT_SETTINGS, false, true)).toHaveProperty(
      "animated",
      "",
    );
    expect(
      rendererAttributes(DEFAULT_SETTINGS, false, false),
    ).not.toHaveProperty("animated");
    expect(OPTIONAL_ATTRIBUTES).toContain("animated");
  });

  it("overrides book colors only for themes that need it", () => {
    expect(bookCss(DEFAULT_SETTINGS, "x")).not.toContain("color: inherit");
    expect(bookCss({ ...DEFAULT_SETTINGS, theme: "dark" }, "x")).toContain(
      "color: inherit",
    );
  });

  it("uses the bundled Garamond by default", () => {
    const css = bookCss(DEFAULT_SETTINGS, "http://tauri.localhost");
    expect(DEFAULT_SETTINGS.font).toBe("garamond");
    // An @import must come first, and book frames load it from the app.
    expect(
      css.startsWith(
        '@import url("http://tauri.localhost/fonts/eb-garamond/index.css");',
      ),
    ).toBe(true);
    expect(css).toContain('font-family: "EB Garamond Variable"');
  });

  it("loads the bundled Literata when it is picked", () => {
    const css = bookCss(
      { ...DEFAULT_SETTINGS, font: "literata" },
      "http://tauri.localhost",
    );
    expect(
      css.startsWith(
        '@import url("http://tauri.localhost/fonts/literata/index.css");',
      ),
    ).toBe(true);
    expect(css).toContain('font-family: "Literata Variable"');
    expect(css).not.toContain("eb-garamond");
  });

  it("keeps Literata when settings are loaded again", () => {
    const saved = JSON.stringify({ font: "literata" });
    const storage = {
      getItem: (k: string) =>
        k === "readmax.readerSettings.v2" ? saved : null,
    } as Storage;
    expect(loadSettings(storage).font).toBe("literata");
  });

  const BOOKERLY: FontFile[] = [
    { id: "a1", family: "Bookerly", weight: 400, italic: false, url: "blob:r" },
    { id: "b2", family: "Bookerly", weight: 700, italic: true, url: "blob:bi" },
    { id: "c3", family: "Other", weight: 400, italic: false, url: "blob:o" },
  ];

  it("uses a font the user added, with every file of its family", () => {
    const css = bookCss(
      { ...DEFAULT_SETTINGS, font: "user:Bookerly" },
      "x",
      BOOKERLY,
    );
    expect(css).toContain(
      '@font-face { font-family: "Readmax user Bookerly"; src: url("blob:r"); font-weight: 400; font-style: normal; }',
    );
    expect(css).toContain(
      '@font-face { font-family: "Readmax user Bookerly"; src: url("blob:bi"); font-weight: 700; font-style: italic; }',
    );
    expect(css).not.toContain("blob:o");
    expect(css).toContain(
      'font-family: "Readmax user Bookerly", Georgia, serif',
    );
    expect(css).not.toContain("@import");
  });

  it("falls back to Garamond when an added font is gone", () => {
    const css = bookCss(
      { ...DEFAULT_SETTINGS, font: "user:Gone" },
      "x",
      BOOKERLY,
    );
    expect(css).toContain("eb-garamond");
    expect(css).not.toContain("@font-face");
  });

  it("escapes quotes in a family name", () => {
    expect(cssFamily('Odd "Name" \\ X')).toBe(
      '"Readmax user Odd \\"Name\\" \\\\ X"',
    );
  });

  it("registers the UI font under an unquoted name", () => {
    // FontFace keeps quotes as part of the name, so the preview never matched.
    expect(faceName('Odd "Name"')).toBe('Readmax user Odd "Name"');
  });

  it("keeps an added font when settings are loaded again", () => {
    expect(parseSettings({ font: "user:Bookerly" }).font).toBe("user:Bookerly");
    expect(parseSettings({ font: "user:" }).font).toBe("garamond");
    expect(parseSettings({ font: "bookerly" }).font).toBe("garamond");
  });

  it("leaves the publisher font alone when asked to", () => {
    const book = bookCss({ ...DEFAULT_SETTINGS, font: "publisher" }, "x");
    expect(book).not.toContain("font-family");
    expect(book).not.toContain("@import");
    expect(bookCss({ ...DEFAULT_SETTINGS, font: "serif" }, "x")).toContain(
      "Georgia",
    );
  });
});

describe("themes", () => {
  it("offers a pure black theme for OLED screens", () => {
    expect(parseSettings({ theme: "black" }).theme).toBe("black");
    expect(THEMES.black.bg).toBe("#000000");
    expect(THEMES.black.forceColors).toBe(true);
  });
});

describe("loadSettings", () => {
  const storage = (entries: Record<string, string>) =>
    ({ getItem: (k: string) => entries[k] ?? null }) as Storage;

  it("moves 0.4 settings from the old default font to Garamond", () => {
    const old = storage({
      "readmax.readerSettings.v1": JSON.stringify({
        font: "publisher",
        fontSize: 120,
      }),
    });
    const s = loadSettings(old);
    expect(s.font).toBe("garamond");
    expect(s.fontSize).toBe(120);
  });

  it("keeps a font that was picked on purpose", () => {
    const old = storage({
      "readmax.readerSettings.v1": JSON.stringify({ font: "sans" }),
    });
    expect(loadSettings(old).font).toBe("sans");
    const now = storage({
      "readmax.readerSettings.v2": JSON.stringify({ font: "publisher" }),
    });
    expect(loadSettings(now).font).toBe("publisher");
  });
});

describe("jumpTo", () => {
  it("fails loudly when foliate cannot resolve a contents link", async () => {
    // foliate's goTo catches its own errors and resolves to undefined.
    const view = { goTo: () => Promise.resolve(undefined) };
    await expect(jumpTo(view, "Text/missing.xhtml#c3")).rejects.toThrow(
      "Text/missing.xhtml#c3",
    );
  });

  it("succeeds when foliate resolves the link", async () => {
    const view = { goTo: () => Promise.resolve({ index: 2 }) };
    await expect(jumpTo(view, "Text/ch2.xhtml")).resolves.toBeUndefined();
  });
});

describe("tapZone", () => {
  it("splits the width 30 / 40 / 30", () => {
    expect(tapZone(10, 1000)).toBe("left");
    expect(tapZone(500, 1000)).toBe("middle");
    expect(tapZone(990, 1000)).toBe("right");
    expect(tapZone(5, 0)).toBe("middle");
  });
});

describe("locator", () => {
  // foliate-js reported NaN on the first relocate of a MOBI book: React
  // warned about the slider, and the saved place would hold no number.
  it("reads a missing or NaN fraction as 0", () => {
    expect(fractionOf({ cfi: "", fraction: Number.NaN })).toBe(0);
    expect(fractionOf({ cfi: "" })).toBe(0);
    expect(fractionOf({ cfi: "", fraction: 0.25 })).toBe(0.25);
    const loc = toLocator(
      { cfi: "epubcfi(/6/2!/4)", fraction: Number.NaN },
      false,
    );
    expect(loc?.fraction).toBe(0);
  });

  it("uses a CFI with a snippet for reflowable books", () => {
    const loc = toLocator(
      {
        cfi: "epubcfi(/6/4!/4/2)",
        fraction: 0.3,
        range: { toString: () => "  It was\n a  dark night " } as Range,
      },
      false,
    );
    expect(loc).toEqual({
      kind: "cfi",
      cfi: "epubcfi(/6/4!/4/2)",
      fraction: 0.3,
      snippet: "It was a dark night",
    });
    expect(toInitTarget(loc!)).toBe("epubcfi(/6/4!/4/2)");
  });

  it("opens a place taken over from another file by its fraction", () => {
    expect(toInitTarget(placeAt(0.42))).toEqual({ fraction: 0.42 });
  });

  it("uses the page index for fixed-layout books", () => {
    const loc = toLocator(
      { cfi: "", fraction: 0.5, section: { current: 9, total: 20 } },
      true,
    );
    expect(loc).toEqual({ kind: "page", index: 9, total: 20, fraction: 0.5 });
    expect(toInitTarget(loc!)).toBe(9);
  });

  it("caps snippets and drops empty ones", () => {
    expect(snippetOf("x".repeat(500))).toHaveLength(120);
    expect(snippetOf("   ")).toBeNull();
  });
});

describe("metadata", () => {
  it("reads strings, language maps and contributor objects", () => {
    expect(fromLanguageMap({ en: "Title" })).toBe("Title");
    expect(
      formatAuthors([{ name: "Ann" }, "Bob", { name: { en: "Cy" } }, ""]),
    ).toBe("Ann, Bob, Cy");
    expect(formatAuthors(undefined)).toBe("");
  });
});

describe("realTitle", () => {
  // foliate names a comic without ComicInfo after its file, and the reader
  // saved that as the title: "sample.cbz" showed with its extension.
  it("drops a title that is only the file name", () => {
    expect(realTitle("sample.cbz", "sample.cbz")).toBeNull();
    expect(realTitle(" Sample.CBZ ", "sample.cbz")).toBeNull();
  });

  it("keeps a real title", () => {
    expect(realTitle("Dune", "dune.epub")).toBe("Dune");
    expect(realTitle("", "x.epub")).toBeNull();
  });
});

describe("swipeTurned", () => {
  // foliate snaps on every touch end, a tap included, so "snap" alone does
  // not mean a swipe: hiding the bars on it undid every tap that showed them.
  const at = (cfi: string) => ({ cfi });

  it("ignores the snap that follows a tap", () => {
    expect(swipeTurned("snap", at("/6/4!/2"), at("/6/4!/2"))).toBe(false);
  });

  it("sees a swipe that changed the page", () => {
    expect(swipeTurned("snap", at("/6/4!/2"), at("/6/4!/8"))).toBe(true);
  });

  it("ignores other reasons", () => {
    expect(swipeTurned("page", at("a"), at("b"))).toBe(false);
  });
});
