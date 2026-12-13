// How settings reach the book (renderer attributes and CSS) and how the
// theme colours the reader's own bars and sheets.
import type { CSSProperties } from "react";
import type { FoliateView } from "../engine/foliate";
import {
  bookCss,
  OPTIONAL_ATTRIBUTES,
  rendererAttributes,
} from "../engine/layout";
import type { ReaderSettings } from "../settings/settings";
import type { Theme } from "../settings/themes";
import type { FontFile } from "../settings/userFonts";
import { reducedMotion } from "../../ui/presence";

export function applySettings(
  view: FoliateView,
  settings: ReaderSettings,
  userFonts: readonly FontFile[],
) {
  const attrs = rendererAttributes(
    settings,
    view.isFixedLayout,
    !reducedMotion(),
  );
  for (const name of OPTIONAL_ATTRIBUTES)
    if (!(name in attrs)) view.renderer.removeAttribute(name);
  for (const [name, value] of Object.entries(attrs))
    view.renderer.setAttribute(name, value);
  if (!view.isFixedLayout)
    view.renderer.setStyles?.(
      bookCss(settings, window.location.origin, userFonts),
    );
}

/** CSS variables for the reader's bars and sheets in this theme. */
export function themeStyle(theme: Theme): CSSProperties {
  const sheetBg = theme.dark ? theme.panel : theme.bg;
  return {
    "--reader-bg": theme.bg,
    "--reader-fg": theme.fg,
    "--reader-panel": theme.panel,
    "--reader-border": theme.border,
    "--reader-link": theme.link,
    "--sheet-bg": sheetBg,
    "--sheet-ink": theme.fg,
    "--sheet-ink-2": `color-mix(in srgb, ${theme.fg}, ${theme.bg} 40%)`,
    "--sheet-line": theme.border,
    "--sheet-fill": theme.dark
      ? `color-mix(in srgb, ${theme.fg} 12%, ${sheetBg})`
      : theme.panel,
    colorScheme: theme.dark ? "dark" : "light",
  } as CSSProperties;
}
