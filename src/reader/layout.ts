// Turns reader settings into what foliate-js needs: renderer attributes and a
// stylesheet injected into each book document.
import type { ReaderSettings } from "./settings";
import { THEMES } from "./themes";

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
    // foliate slides pages, and lets a swipe drag the page, only when set.
    ...(motion && { animated: "" }),
  };
}

/** Boolean renderer attributes that rendererAttributes may leave out. */
export const OPTIONAL_ATTRIBUTES = ["animated"];

/** Bundled font CSS, under public/ (scripts/assets/copy-fonts.ts). Book
 *  documents live in their own frames, so they load it by absolute URL from
 *  the app's origin. */
const BUNDLED_CSS: Partial<Record<ReaderSettings["font"], string>> = {
  garamond: "/fonts/eb-garamond/index.css",
  literata: "/fonts/literata/index.css",
};

/** CSS for reflowable book documents (EPUB). `appOrigin` is where the app's
 *  own files are served, like "http://tauri.localhost". */
export function bookCss(s: ReaderSettings, appOrigin: string): string {
  const theme = THEMES[s.theme];
  const rules = [
    `html {
      color-scheme: ${theme.dark ? "dark" : "light"};
      font-size: ${s.fontSize}% !important;
    }`,
    `p, li, blockquote, dd {
      line-height: ${s.lineHeight} !important;
      text-align: ${s.justify ? "justify" : "start"};
      hyphens: ${s.justify ? "auto" : "manual"};
      widows: 2;
      orphans: 2;
    }`,
    // Keep explicit alignment the book asks for.
    `[align="left"] { text-align: left; }
     [align="right"] { text-align: right; }
     [align="center"] { text-align: center; }`,
    `pre { white-space: pre-wrap !important; }`,
  ];
  if (s.font !== "publisher") {
    rules.push(`body, p, div, span, li, blockquote, h1, h2, h3, h4, h5, h6 {
      font-family: ${FONT_STACKS[s.font]} !important;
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
  const fontCss = BUNDLED_CSS[s.font];
  if (fontCss) rules.unshift(`@import url("${appOrigin}${fontCss}");`);
  return rules.join("\n");
}
