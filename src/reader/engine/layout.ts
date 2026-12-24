// Turns reader settings into what foliate-js needs: renderer attributes and a
// stylesheet injected into each book document.
import {
  userFamily,
  type BuiltInFont,
  type ReaderSettings,
  type ThemeName,
} from "../settings/settings";
import { THEMES } from "../settings/themes";
import { cssFamily, type FontFile } from "../settings/userFonts";

const FONT_STACKS = {
  garamond: '"EB Garamond Variable", Garamond, Georgia, serif',
  literata: '"Literata Variable", Literata, Georgia, serif',
  serif: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
  sans: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
} as const;

/** Attributes for foliate's renderer element: paginator or fixed layout. */
export function rendererAttributes(
  s: ReaderSettings,
  fixedLayout: boolean,
  motion: boolean,
): Record<string, string> {
  if (fixedLayout) return { zoom: s.pageFit };
  return {
    flow: s.flow,
    gap: `${s.margin}%`,
    "max-inline-size": `${s.maxWidth}px`,
    // Left out, foliate picks one or two from the width.
    ...(s.columns !== "auto" && {
      "max-column-count": s.columns === "one" ? "1" : "2",
    }),
    // foliate slides pages, and lets a swipe drag the page, only when set.
    ...(motion && s.animate && { animated: "" }),
  };
}

/** Boolean renderer attributes that rendererAttributes may leave out. */
export const OPTIONAL_ATTRIBUTES = ["animated", "max-column-count"];

/** Turns white paper into each dark theme's page colour. The half turn of
 *  the hues brings colours most of the way back: red turns pink, not cyan. */
const DARK_PAGES: Partial<Record<ThemeName, string>> = {
  dark: "invert(0.93) hue-rotate(180deg)",
  black: "invert(1) hue-rotate(180deg) brightness(0.8)",
};

/** The CSS filter for the pages of a PDF, whose colours are in the file.
 *  `theme` is the one on screen now, which may follow the system. */
export function pageFilter(
  s: ReaderSettings,
  theme: ThemeName,
  format: string,
): string {
  if (!s.darkPages || format !== "pdf") return "none";
  return DARK_PAGES[theme] ?? "none";
}

/** Bundled font CSS, under public/ (scripts/assets/copy-fonts.ts). Book
 *  documents live in their own frames, so they load it by absolute URL from
 *  the app's origin. BASE_URL is "/" in the app and "/app/" on the web. */
const BUNDLED_CSS: Partial<Record<BuiltInFont, string>> = {
  garamond: `${import.meta.env.BASE_URL}fonts/eb-garamond/index.css`,
  literata: `${import.meta.env.BASE_URL}fonts/literata/index.css`,
};

/** The font-family value and @font-face rules for the chosen font. An added
 *  font that is gone falls back to the default. */
function fontRules(
  font: ReaderSettings["font"],
  userFonts: readonly FontFile[],
): { bundledCss?: string; stack?: string; faces: string[] } {
  const family = userFamily(font);
  if (family === null) {
    const builtIn = font as BuiltInFont;
    return {
      bundledCss: BUNDLED_CSS[builtIn],
      stack: builtIn === "publisher" ? undefined : FONT_STACKS[builtIn],
      faces: [],
    };
  }
  const files = userFonts.filter((f) => f.family === family);
  if (files.length === 0)
    return {
      bundledCss: BUNDLED_CSS.garamond,
      stack: FONT_STACKS.garamond,
      faces: [],
    };
  const name = cssFamily(family);
  return {
    stack: `${name}, Georgia, serif`,
    faces: files.map(
      (f) =>
        `@font-face { font-family: ${name}; src: url("${f.url}"); font-weight: ${f.weight}; font-style: ${f.italic ? "italic" : "normal"}; }`,
    ),
  };
}

const INDENTS = { none: "0", indent: "1.5em" } as const;
const PARAGRAPH_SPACING = { none: "0", small: "0.5em", large: "1em" } as const;

/** Rules only for the options set away from the book's own styles, so a
 *  book keeps its look until the reader asks otherwise. */
function paragraphRules(s: ReaderSettings): string[] {
  const p: string[] = [];
  if (s.indent !== "book")
    p.push(`text-indent: ${INDENTS[s.indent]} !important;`);
  if (s.paragraphSpacing !== "book")
    p.push(
      `margin-block: ${PARAGRAPH_SPACING[s.paragraphSpacing]} !important;`,
    );
  const rules = p.length ? [`p { ${p.join(" ")} }`] : [];
  const text: string[] = [];
  if (s.wordSpacing > 0)
    text.push(`word-spacing: ${s.wordSpacing / 100}em !important;`);
  if (s.letterSpacing > 0)
    text.push(`letter-spacing: ${s.letterSpacing / 100}em !important;`);
  // Not !important, and on blocks only: bold words inside stay bolder.
  if (s.fontWeight !== 400) text.push(`font-weight: ${s.fontWeight};`);
  if (text.length)
    rules.push(`body, p, li, blockquote, dd { ${text.join(" ")} }`);
  return rules;
}

/** CSS for reflowable book documents (EPUB). `appOrigin` is where the app's
 *  own files are served, like "http://tauri.localhost". */
/** EPUB 3 footnotes the book keeps in the text. A tap on the reference
 *  opens them in a sheet, as foliate-js's own reader does. `*|type` matches
 *  epub:type without an @namespace rule, which would have to follow @import. */
export const HIDDEN_FOOTNOTES =
  'aside[*|type~="footnote"], aside[role~="doc-footnote"]';

export function bookCss(
  s: ReaderSettings,
  appOrigin: string,
  userFonts: readonly FontFile[] = [],
): string {
  const font = fontRules(s.font, userFonts);
  const theme = THEMES[s.theme];
  const rules = [
    `html {
      color-scheme: ${theme.dark ? "dark" : "light"};
      font-size: ${s.fontSize}% !important;
    }`,
    `p, li, blockquote, dd {
      line-height: ${s.lineHeight} !important;
      text-align: ${s.justify ? "justify" : "start"};
      hyphens: ${s.hyphenate ? "auto" : "manual"};
      widows: 2;
      orphans: 2;
    }`,
    ...paragraphRules(s),
    // Keep explicit alignment the book asks for.
    `[align="left"] { text-align: left; }
     [align="right"] { text-align: right; }
     [align="center"] { text-align: center; }`,
    // foliate-js sets this in pages only; scrolled, a long word at a large
    // text size would run off the screen.
    `html { overflow-wrap: break-word; }`,
    `pre { white-space: pre-wrap !important; }`,
    `${HIDDEN_FOOTNOTES} { display: none !important; }`,
  ];
  rules.push(...font.faces);
  if (font.stack) {
    rules.push(`body, p, div, span, li, blockquote, h1, h2, h3, h4, h5, h6 {
      font-family: ${font.stack} !important;
    }`);
  }
  if (theme.forceColors) {
    rules.push(`html, body {
      color: ${theme.fg} !important;
      background: transparent !important;
    }
    body * {
      color: inherit !important;
      background-color: transparent !important;
      border-color: ${theme.border} !important;
    }
    a, a * { color: ${theme.link} !important; }`);
  }
  // @import is only valid before every other rule.
  if (font.bundledCss)
    rules.unshift(`@import url("${appOrigin}${font.bundledCss}");`);
  return rules.join("\n");
}
