// Turns reader settings into what foliate-js needs: renderer attributes and a
// stylesheet injected into each book document.
import type { ReaderSettings } from "./settings";
import { THEMES } from "./themes";

const FONT_STACKS = {
  serif: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
  sans: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
} as const;

/** Attributes for foliate's renderer element: paginator or fixed layout. */
export function rendererAttributes(
  s: ReaderSettings,
  fixedLayout: boolean,
): Record<string, string> {
  if (fixedLayout) return { zoom: s.pageFit };
  return {
    flow: s.flow,
    gap: `${s.margin}%`,
    "max-inline-size": `${s.maxWidth}px`,
  };
}

/** CSS for reflowable book documents (EPUB). */
export function bookCss(s: ReaderSettings): string {
  const theme = THEMES[s.theme];
  const rules = [
    `html {
      color-scheme: ${s.theme === "dark" ? "dark" : "light"};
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
  return rules.join("\n");
}
