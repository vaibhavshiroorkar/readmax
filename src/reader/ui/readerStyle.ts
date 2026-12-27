// How settings reach the book (renderer attributes and CSS) and how the
// theme colours the reader's own bars and sheets.
import type { CSSProperties } from "react";
import { styleJoined } from "../engine/brokenLines";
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

/** The CSS each open book was last given. */
const sentCss = new WeakMap<FoliateView["renderer"], string>();

/** Sends only what changed: foliate lays the book out again for every
 *  attribute and stylesheet it is given, even one equal to the last. */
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
    if (view.renderer.getAttribute(name) !== value)
      view.renderer.setAttribute(name, value);
  if (view.isFixedLayout) return;
  const css = bookCss(settings, window.location.origin, userFonts);
  if (sentCss.get(view.renderer) === css) return;
  sentCss.set(view.renderer, css);
  view.renderer.setStyles?.(css);
  for (const { doc } of view.renderer.getContents()) if (doc) styleJoined(doc);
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
