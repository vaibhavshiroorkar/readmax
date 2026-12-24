import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { toInitTarget } from "../engine/locator";
import type { Mark } from "../marks/marks";
import { jumpTo } from "../engine/navigate";
import type { ReaderSettings } from "../settings/settings";
import type { FontFile } from "../settings/userFonts";
import { FindSheet } from "../find/FindSheet";
import type { Find } from "../find/useFind";
import { GoogleSheet } from "../google/GoogleSheet";
import { ContentsSheet } from "./ContentsSheet";
import { DefinitionSheet } from "./DefinitionSheet";
import { FootnoteSheet } from "./FootnoteSheet";
import type { Panel } from "./ReaderBars";
import { LayoutSheet, ThemeSheet } from "./ReaderSheets";
import { TextSheet } from "./TextControls";

export function ReaderPanels({
  sheet,
  defining,
  view,
  location,
  settings,
  onSettings,
  userFonts,
  onFontsChange,
  bookmarks,
  onRemoveBookmark,
  find,
  format,
  onClose: close,
  onJump,
  onError,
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
  bookmarks: readonly Mark[];
  onRemoveBookmark: (mark: Mark) => void;
  find: Find;
  format: string;
  onClose: () => void;
  onJump: (move: Promise<unknown>) => void;
  onError: (message: string) => void;
}) {
  const toc = view?.book.toc ?? [];
  const fixed = !!view?.isFixedLayout;
  const shown = typeof sheet.shown === "object" ? sheet.shown : null;
  const note = shown && "footnote" in shown ? shown : null;
  const google = shown && "google" in shown ? shown : null;
  return (
    <>
      {note && (
        <FootnoteSheet
          text={note.footnote}
          fontSize={settings.fontSize}
          lineHeight={settings.lineHeight}
          leaving={sheet.leaving}
          onClose={close}
          onGo={() => {
            close();
            if (view) onJump(view.goTo(note.href));
          }}
        />
      )}
      {google && (
        <GoogleSheet
          text={google.google}
          leaving={sheet.leaving}
          onClose={close}
          onError={onError}
        />
      )}
      {sheet.shown === "define" && defining && (
        <DefinitionSheet
          word={defining}
          leaving={sheet.leaving}
          onClose={close}
        />
      )}
      {sheet.shown === "toc" && (
        <ContentsSheet
          leaving={sheet.leaving}
          toc={toc}
          currentHref={location?.tocItem?.href}
          bookmarks={bookmarks}
          onRemoveBookmark={onRemoveBookmark}
          onSelectPlace={(place) => {
            close();
            if (view) onJump(view.goTo(toInitTarget(place)));
          }}
          onClose={close}
          onSelect={(href) => {
            close();
            if (view) onJump(jumpTo(view, href));
          }}
        />
      )}
      {sheet.shown === "find" && (
        <FindSheet
          leaving={sheet.leaving}
          find={find}
          format={format}
          pages={fixed ? (view?.book.sections.length ?? null) : null}
          onSelect={(index) => {
            close();
            find.goTo(index);
          }}
          onClose={close}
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
          format={format}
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
