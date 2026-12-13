// The reading categories of the Settings page: Text, Colours, Pages and
// taps, Reading screen. They reuse the reader sheets' controls and add the
// options that only Settings shows.
import {
  Choices,
  FlowControls,
  PageFitControls,
  ThemeControls,
  VolumeKeyControls,
  type ControlProps,
} from "../reader/ui/ReaderSheets";
import { FONTS, Slider, TextControls } from "../reader/ui/TextControls";
import {
  RANGES,
  userFamily,
  type ReaderSettings,
} from "../reader/settings/settings";
import { THEMES } from "../reader/settings/themes";
import { cssFamily, type FontFile } from "../reader/settings/userFonts";
import { LOOKS, setLook, useLook, type Look } from "../ui/look";
import { isAndroid } from "../ui/platform";

type BooleanKey = {
  [K in keyof ReaderSettings]: ReaderSettings[K] extends boolean ? K : never;
}[keyof ReaderSettings];

/** An on/off setting as a row: the label, an optional note, a switch. */
export function Toggle({
  label,
  note,
  on,
  onChange,
}: {
  label: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      className="settings-toggle"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
    >
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      <span className="settings-switch" aria-hidden="true" />
    </button>
  );
}

function SettingToggle({
  settings,
  onChange,
  setting,
  ...rest
}: ControlProps & { setting: BooleanKey; label: string; note?: string }) {
  return (
    <Toggle
      {...rest}
      on={settings[setting]}
      onChange={(on) => onChange({ ...settings, [setting]: on })}
    />
  );
}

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
      <TextControls
        {...controls}
        userFonts={userFonts}
        onFontsChange={onFontsChange}
      />
      <SettingToggle
        {...controls}
        setting="hyphenate"
        label="Hyphenation"
        note="Break long words at the end of a line"
      />
      <p className="sheet-label">Text weight</p>
      <Choices
        {...controls}
        setting="fontWeight"
        options={[
          [400, "Normal"],
          [500, "Medium"],
          [600, "Bold"],
        ]}
      />
      <p className="sheet-label">First line of a paragraph</p>
      <Choices
        {...controls}
        setting="indent"
        options={[
          ["book", "Book's own"],
          ["none", "No indent"],
          ["indent", "Indent"],
        ]}
      />
      <p className="sheet-label">Space between paragraphs</p>
      <Choices
        {...controls}
        setting="paragraphSpacing"
        options={[
          ["book", "Book's own"],
          ["none", "None"],
          ["small", "Small"],
          ["large", "Large"],
        ]}
      />
      <Slider
        label="Word spacing"
        value={settings.wordSpacing}
        range={RANGES.wordSpacing}
        shown={settings.wordSpacing ? `+${settings.wordSpacing}%` : "Book's"}
        onChange={(v) => controls.onChange({ ...settings, wordSpacing: v })}
      />
      <Slider
        label="Letter spacing"
        value={settings.letterSpacing}
        range={RANGES.letterSpacing}
        shown={
          settings.letterSpacing ? `+${settings.letterSpacing}%` : "Book's"
        }
        onChange={(v) => controls.onChange({ ...settings, letterSpacing: v })}
      />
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
  const theme = THEMES[s.theme];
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
  system: "Like the system",
  light: "Light",
  dark: "Dark",
};

export function ColoursCategory(controls: ControlProps) {
  const { look } = useLook();
  return (
    <>
      <p className="sheet-label">Book theme</p>
      <ThemeControls {...controls} />
      <p className="sheet-label">The app's look</p>
      <div className="seg">
        {LOOKS.map((l) => (
          <button key={l} aria-pressed={look === l} onClick={() => setLook(l)}>
            {LOOK_LABELS[l]}
          </button>
        ))}
      </div>
      <p className="settings-note">
        The library and Settings. Books keep their own theme.
      </p>
    </>
  );
}

export function PagesCategory(controls: ControlProps) {
  return (
    <>
      <p className="sheet-label">EPUB books</p>
      <FlowControls {...controls} />
      <SettingToggle
        {...controls}
        setting="animate"
        label="Page turn animation"
        note="Pages slide. Always off on an e-ink screen"
      />
      <p className="sheet-label">Taps on the page</p>
      <Choices
        {...controls}
        setting="tapZones"
        options={[
          ["sides", "Left back"],
          ["forward", "Both forward"],
          ["off", "Bars only"],
        ]}
      />
      <p className="settings-note">
        The left and right thirds of the page turn it; the middle shows the
        bars. Left back: the left third goes back. Both forward suits reading
        with one hand. Bars only: turn pages by swiping.
      </p>
      <p className="sheet-label">PDF and comic pages</p>
      <PageFitControls {...controls} />
      <VolumeKeyControls {...controls} />
    </>
  );
}

export function ScreenCategory(controls: ControlProps) {
  return (
    <>
      <p className="sheet-label">Status line under the page</p>
      <SettingToggle {...controls} setting="statusChapter" label="Chapter" />
      <SettingToggle
        {...controls}
        setting="statusTimeLeft"
        label="Time left in the chapter"
      />
      <SettingToggle
        {...controls}
        setting="statusProgress"
        label="Progress"
        note="Percent read, or the page number in a PDF"
      />
      <SettingToggle {...controls} setting="statusClock" label="Clock" />
      {isAndroid && (
        <>
          <p className="sheet-label">Screen</p>
          <SettingToggle
            {...controls}
            setting="keepAwake"
            label="Keep the screen on"
            note="While a book is open"
          />
        </>
      )}
    </>
  );
}
