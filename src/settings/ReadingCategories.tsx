// The reading categories of the Settings page: Text, Colours, Pages. They
// show the reader sheets' own controls, all of them. Rare options sit under
// More, closed at first.
import type { ControlProps } from "../reader/ui/controls";
import {
  ColumnControls,
  DarkPagesControl,
  HyphenationControl,
  KeepAwakeControl,
  SpacingControls,
  StatusControls,
  TurnControls,
} from "../reader/ui/MoreControls";
import {
  FlowControls,
  OrientationControls,
  PageFitControls,
  ThemeControls,
  VolumeKeyControls,
} from "../reader/ui/ReaderSheets";
import { FONTS, TextControls } from "../reader/ui/TextControls";
import { userFamily, type ReaderSettings } from "../reader/settings/settings";
import { themeNow } from "../reader/settings/systemTheme";
import { THEMES } from "../reader/settings/themes";
import { cssFamily, type FontFile } from "../reader/settings/userFonts";
import { LOOKS, setLook, useLook, useSystemDark, type Look } from "../ui/look";
import { isAndroid } from "../ui/platform";
import { Expand, Section } from "./Section";

export function TextCategory({
  userFonts,
  onFontsChange,
  ...controls
}: ControlProps & {
  userFonts: readonly FontFile[];
  onFontsChange: (files: readonly FontFile[]) => void;
}) {
  const { settings } = controls;
  return (
    <>
      <TextPreview settings={settings} userFonts={userFonts} />
      <Section>
        <TextControls
          {...controls}
          userFonts={userFonts}
          onFontsChange={onFontsChange}
        />
        <HyphenationControl {...controls} />
        <Expand label="More" hint="Weight, indent, word spacing">
          <SpacingControls {...controls} />
        </Expand>
      </Section>
    </>
  );
}

/** A sample page drawn with the text settings, since no book is open here.
 *  "Book's own" options show a common novel layout: indented, no gap. */
function TextPreview({
  settings: s,
  userFonts,
}: {
  settings: ReaderSettings;
  userFonts: readonly FontFile[];
}) {
  const theme = THEMES[themeNow(s, useSystemDark())];
  const family = userFamily(s.font);
  const fontFamily =
    family !== null && userFonts.some((f) => f.family === family)
      ? `${cssFamily(family)}, Georgia, serif`
      : (FONTS.find(([value]) => value === s.font)?.[2] ?? FONTS[0][2]);
  const paragraph = {
    margin: 0,
    marginBlockEnd: { book: 0, none: 0, small: "0.5em", large: "1em" }[
      s.paragraphSpacing
    ],
    textIndent: s.indent === "none" ? 0 : "1.5em",
    textAlign: s.justify ? "justify" : "start",
    hyphens: s.hyphenate ? "auto" : "manual",
  } as const;
  return (
    <div
      className="settings-preview"
      lang="en"
      aria-label="Preview"
      style={{
        background: theme.bg,
        color: theme.fg,
        borderColor: theme.border,
        fontFamily,
        fontSize: `${(1.05 * s.fontSize) / 100}rem`,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        wordSpacing: `${s.wordSpacing / 100}em`,
        letterSpacing: `${s.letterSpacing / 100}em`,
        paddingInline: `max(0.9rem, ${s.margin}%)`,
      }}
    >
      <p style={{ ...paragraph, textIndent: 0 }}>
        The lighthouse keeper wrote down the weather every morning, though no
        ship had passed in eleven years.
      </p>
      <p style={paragraph}>
        Wind from the west, he would write, and then underline it twice, as if
        the wind might otherwise forget which way to blow.
      </p>
    </div>
  );
}

const LOOK_LABELS: Record<Look, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

export function ColoursCategory(controls: ControlProps) {
  const { look } = useLook();
  return (
    <>
      <Section title="Books">
        <p className="sheet-label">Theme</p>
        <ThemeControls {...controls} />
        <DarkPagesControl {...controls} />
      </Section>
      <Section title="Library and menus">
        <p className="sheet-label">Theme</p>
        <div className="seg">
          {LOOKS.map((l) => (
            <button
              key={l}
              aria-pressed={look === l}
              onClick={() => setLook(l)}
            >
              {LOOK_LABELS[l]}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

export function PagesCategory(controls: ControlProps) {
  return (
    <>
      <Section title="Turning pages">
        <p className="sheet-label">EPUB layout</p>
        <FlowControls {...controls} />
        <ColumnControls {...controls} />
        <p className="settings-note">
          Side by side on a wide window or a phone held sideways.
        </p>
        <TurnControls {...controls} />
      </Section>
      <Section title="PDF and comics">
        <p className="sheet-label">Page fit</p>
        <PageFitControls {...controls} />
        <VolumeKeyControls {...controls} />
      </Section>
      <Section title="Status line">
        <StatusControls {...controls} />
      </Section>
      {isAndroid && (
        <Section title="Screen">
          <KeepAwakeControl {...controls} />
          <OrientationControls {...controls} />
        </Section>
      )}
    </>
  );
}
