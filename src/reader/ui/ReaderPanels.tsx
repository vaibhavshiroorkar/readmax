import { Sheet } from "../../ui/Sheet";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { jumpTo } from "../engine/navigate";
import type { ReaderSettings } from "../settings/settings";
import type { FontFile } from "../settings/userFonts";
import { DefinitionSheet } from "./DefinitionSheet";
import type { Panel } from "./ReaderBars";
import { LayoutSheet, ThemeSheet } from "./ReaderSheets";
import { TextSheet } from "./TextControls";
import { TocSheet } from "./TocSheet";

export function ReaderPanels({
  sheet,
  defining,
  view,
  location,
  settings,
  onSettings,
  userFonts,
  onFontsChange,
  onClose: close,
  onJump,
}: {
  /** The open sheet, kept while it plays its exit. */
  sheet: { shown: Panel; leaving: boolean };
  defining: string | null;
  view: FoliateView | null;
  location: RelocateDetail | null;
  settings: ReaderSettings;
  onSettings: (settings: ReaderSettings) => void;
  userFonts: readonly FontFile[];
  onFontsChange: (files: readonly FontFile[]) => void;
  onClose: () => void;
  onJump: (move: Promise<unknown>) => void;
}) {
  const toc = view?.book.toc ?? [];
  const fixed = !!view?.isFixedLayout;
  return (
    <>
      {sheet.shown && typeof sheet.shown === "object" && (
        <Sheet title="Footnote" leaving={sheet.leaving} onClose={close}>
          <div
            dir="auto"
            style={{
              whiteSpace: "pre-line",
              overflowWrap: "anywhere",
              fontSize: `${settings.fontSize}%`,
              lineHeight: settings.lineHeight,
            }}
          >
            {sheet.shown.footnote}
          </div>
        </Sheet>
      )}
      {sheet.shown === "define" && defining && (
        <DefinitionSheet
          word={defining}
          leaving={sheet.leaving}
          onClose={close}
        />
      )}
      {sheet.shown === "toc" && (
        <TocSheet
          leaving={sheet.leaving}
          toc={toc}
          currentHref={location?.tocItem?.href}
          onClose={close}
          onSelect={(href) => {
            close();
            if (view) onJump(jumpTo(view, href));
          }}
        />
      )}
      {sheet.shown === "text" && (
        <TextSheet
          settings={settings}
          onChange={onSettings}
          userFonts={userFonts}
          onFontsChange={onFontsChange}
          onClose={close}
          leaving={sheet.leaving}
        />
      )}
      {sheet.shown === "theme" && (
        <ThemeSheet
          leaving={sheet.leaving}
          settings={settings}
          onChange={onSettings}
          onClose={close}
        />
      )}
      {sheet.shown === "layout" && (
        <LayoutSheet
          leaving={sheet.leaving}
          settings={settings}
          fixedLayout={fixed}
          onChange={onSettings}
          onClose={close}
        />
      )}
    </>
  );
}
