// The reading categories of the Settings page: Text, Colours, Pages. They
// reuse the reader sheets' controls and add the options that only Settings
// shows. Rare options sit under More, closed at first.
import {
  Choices,
  FlowControls,
  OrientationControls,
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
import { themeNow } from "../reader/settings/systemTheme";
import { THEMES } from "../reader/settings/themes";
import { cssFamily, type FontFile } from "../reader/settings/userFonts";
import { LOOKS, setLook, useLook, useSystemDark, type Look } from "../ui/look";
import { isAndroid } from "../ui/platform";
import { More, Section } from "./Section";

type BooleanKey = {
  [K in keyof ReaderSettings]: ReaderSettings[K] extends boolean ? K : never;
}[keyof ReaderSettings];

/** An on/off setting as a row: the label, an optional note, a switch. */
export function Toggle({
  label,
  note,
  on,
  onChange,
  disabled,
}: {
  label: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="settings-toggle"
      role="switch"
      aria-checked={on}
      disabled={disabled}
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
      <Section>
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
      </Section>
      <More>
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
        <p className="sheet-label">First line indent</p>
        <Choices
          {...controls}
          setting="indent"
          options={[
            ["book", "Book's own"],
            ["none", "No indent"],
            ["indent", "Indent"],
          ]}
        />
        <p className="sheet-label">Paragraph space</p>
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
      </More>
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
        <p className="sheet-label">Taps on the page</p>
        <Choices
          {...controls}
          setting="tapZones"
          options={[
            ["sides", "Left goes back"],
            ["forward", "Both forward"],
            ["off", "Swipe only"],
          ]}
        />
        <p className="settings-note">The middle of the page shows the bars.</p>
        <SettingToggle
          {...controls}
          setting="animate"
          label="Page turn animation"
          note="Off on e-ink screens"
        />
      </Section>
      <Section title="PDF and comics">
        <p className="sheet-label">Page fit</p>
        <PageFitControls {...controls} />
        <VolumeKeyControls {...controls} />
      </Section>
      <Section title="Status line">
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
          note="Percent read, or the page in a PDF"
        />
        <SettingToggle {...controls} setting="statusClock" label="Clock" />
      </Section>
      {isAndroid && (
        <Section title="Screen">
          <SettingToggle
            {...controls}
            setting="keepAwake"
            label="Keep the screen on while reading"
          />
          <OrientationControls {...controls} />
        </Section>
      )}
    </>
  );
}
