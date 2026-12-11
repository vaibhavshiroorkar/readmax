import { describe, expect, it } from "vitest";
import { bookCss, rendererAttributes } from "./layout";
import { snippetOf, toInitTarget, toLocator } from "./locator";
import { formatAuthors, fromLanguageMap } from "./metadata";
import { DEFAULT_SETTINGS, parseSettings, RANGES } from "./settings";
import { tapZone } from "./taps";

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
    expect(rendererAttributes(DEFAULT_SETTINGS, false)).toEqual({
      flow: "paginated",
      gap: "6%",
      "max-inline-size": "720px",
    });
    expect(rendererAttributes(DEFAULT_SETTINGS, true)).toEqual({
      zoom: "fit-page",
    });
  });

  it("overrides book colors only for themes that need it", () => {
    expect(bookCss(DEFAULT_SETTINGS)).not.toContain("color: inherit");
    expect(bookCss({ ...DEFAULT_SETTINGS, theme: "dark" })).toContain(
      "color: inherit",
    );
  });

  it("leaves the publisher font alone unless asked", () => {
    expect(bookCss(DEFAULT_SETTINGS)).not.toContain("font-family");
    expect(bookCss({ ...DEFAULT_SETTINGS, font: "serif" })).toContain(
      "Georgia",
    );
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
