// The reader's Theme and Layout sheets and the controls they share with the
// Settings page. Contents and Text have files of their own.
import { REFRESH_CHOICES } from "../engine/eink";
import { Sheet } from "../../ui/Sheet";
import { isAndroid } from "../../ui/platform";
import type { ReaderSettings, ThemeName } from "../settings/settings";
import { THEMES } from "../settings/themes";

export type Change = (settings: ReaderSettings) => void;

const THEME_LABELS: [ThemeName, string][] = [
  ["light", "Light"],
  ["sepia", "Sepia"],
  ["dark", "Dark"],
  ["black", "Black"],
  ["contrast", "Contrast"],
];

export interface ControlProps {
  settings: ReaderSettings;
  onChange: Change;
}

export function ThemeSheet({
  onClose,
  leaving,
  ...props
}: ControlProps & { onClose: () => void; leaving?: boolean }) {
  return (
    <Sheet title="Theme" onClose={onClose} leaving={leaving}>
      <ThemeControls {...props} />
    </Sheet>
  );
}

/** Colour theme and e-ink: the Theme sheet's body. */
export function ThemeControls({ settings, onChange }: ControlProps) {
  return (
    <>
      <div className="swatches">
        {THEME_LABELS.map(([name, label]) => (
          <button
            key={name}
            className="swatch"
            aria-pressed={settings.theme === name}
            onClick={() => onChange({ ...settings, theme: name })}
          >
            <span
              style={{ background: THEMES[name].bg, color: THEMES[name].fg }}
            >
              Aa
            </span>
            {label}
          </button>
        ))}
      </div>
      <p className="sheet-label">E-ink screen</p>
      <div className="seg">
        {(
          [
            [false, "Off"],
            [true, "On"],
          ] as const
        ).map(([eink, label]) => (
          <button
            key={label}
            aria-pressed={settings.eink === eink}
            // Turning it on picks the theme an e-ink panel shows best.
            onClick={() =>
              onChange({
                ...settings,
                eink,
                theme: eink ? "contrast" : settings.theme,
              })
            }
          >
            {label}
          </button>
        ))}
      </div>
      {settings.eink && (
        <>
          <p className="sheet-label">Clear ghosting</p>
          <div className="seg">
            {REFRESH_CHOICES.map((every) => (
              <button
                key={every}
                aria-pressed={settings.refreshEvery === every}
                onClick={() => onChange({ ...settings, refreshEvery: every })}
              >
                {every === 0 ? "Never" : `Every ${every}`}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function LayoutSheet({
  settings,
  fixedLayout,
  onChange,
  onClose,
  leaving,
}: ControlProps & {
  fixedLayout: boolean;
  onClose: () => void;
  leaving?: boolean;
}) {
  return (
    <Sheet
      title={fixedLayout ? "Page fit" : "Layout"}
      onClose={onClose}
      leaving={leaving}
    >
      {fixedLayout ? (
        <PageFitControls settings={settings} onChange={onChange} />
      ) : (
        <FlowControls settings={settings} onChange={onChange} />
      )}
      <VolumeKeyControls settings={settings} onChange={onChange} />
    </Sheet>
  );
}

/** One setting as a row of buttons, one per value. */
export function Choices<K extends keyof ReaderSettings>({
  settings,
  onChange,
  setting,
  options,
}: ControlProps & {
  setting: K;
  options: readonly (readonly [ReaderSettings[K], string])[];
}) {
  return (
    <div className="seg">
      {options.map(([value, label]) => (
        <button
          key={label}
          aria-pressed={settings[setting] === value}
          onClick={() => onChange({ ...settings, [setting]: value })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Books that reflow (EPUB): pages or one long scroll. */
export function FlowControls(props: ControlProps) {
  return (
    <Choices
      {...props}
      setting="flow"
      options={[
        ["paginated", "Pages"],
        ["scrolled", "Scroll"],
      ]}
    />
  );
}

/** Fixed pages (PDF, comics): the whole page or the page width. */
export function PageFitControls(props: ControlProps) {
  return (
    <Choices
      {...props}
      setting="pageFit"
      options={[
        ["fit-page", "Whole page"],
        ["fit-width", "Fit width"],
      ]}
    />
  );
}

/** Android only; renders nothing elsewhere. */
export function VolumeKeyControls(props: ControlProps) {
  if (!isAndroid) return null;
  return (
    <>
      <p className="sheet-label">Volume keys</p>
      <Choices
        {...props}
        setting="volumeKeys"
        options={[
          [true, "Turn pages"],
          [false, "Change volume"],
        ]}
      />
    </>
  );
}
