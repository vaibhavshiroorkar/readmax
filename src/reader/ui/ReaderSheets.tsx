// The reader's Theme and Layout sheets and the controls they share with the
// Settings page. Contents and Text have files of their own.
import { REFRESH_CHOICES } from "../engine/eink";
import { Sheet } from "../../ui/Sheet";
import { isAndroid } from "../../ui/platform";
import type { ThemeName } from "../settings/settings";
import { followSystem } from "../settings/systemTheme";
import { THEMES } from "../settings/themes";
import { Choices, type ControlProps } from "./controls";
import {
  ColumnControls,
  DarkPagesControl,
  KeepAwakeControl,
  SheetMore,
  StatusControls,
  TurnControls,
} from "./MoreControls";

const CONTRAST = ["contrast", "Contrast"] as const;
const LIGHT_SEPIA = [
  ["light", "Light"],
  ["sepia", "Sepia"],
] as const;
const LIGHT_LABELS = [...LIGHT_SEPIA, CONTRAST] as const;
const DARK_LABELS = [
  ["dark", "Dark"],
  ["black", "Black"],
] as const;
const THEME_LABELS = [...LIGHT_SEPIA, ...DARK_LABELS, CONTRAST] as const;

export function ThemeSheet({
  onClose,
  leaving,
  format,
  ...props
}: ControlProps & {
  onClose: () => void;
  leaving?: boolean;
  /** The open book's format, like "pdf". */
  format: string;
}) {
  return (
    <Sheet title="Theme" onClose={onClose} leaving={leaving}>
      <ThemeControls {...props} />
      {format === "pdf" && <DarkPagesControl {...props} />}
    </Sheet>
  );
}

function Swatches<T extends ThemeName>({
  label,
  themes,
  chosen,
  onChoose,
}: {
  label: string;
  themes: readonly (readonly [T, string])[];
  chosen: T;
  onChoose: (theme: T) => void;
}) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {themes.map(([name, text]) => (
        <button
          key={name}
          className="swatch"
          aria-pressed={chosen === name}
          onClick={() => onChoose(name)}
        >
          <span style={{ background: THEMES[name].bg, color: THEMES[name].fg }}>
            Aa
          </span>
          {text}
        </button>
      ))}
    </div>
  );
}

/** One theme, or one for each mode of the system. */
function ThemeChoice({ settings, onChange }: ControlProps) {
  const picks = settings.systemTheme;
  return (
    <>
      <div className="seg">
        {(
          [
            [false, "One theme"],
            [true, "Like the system"],
          ] as const
        ).map(([on, label]) => (
          <button
            key={label}
            aria-pressed={!!picks?.on === on}
            onClick={() => onChange(followSystem(settings, on))}
          >
            {label}
          </button>
        ))}
      </div>
      {picks?.on ? (
        <>
          <p className="sheet-label">Light mode</p>
          <Swatches
            label="Light mode"
            themes={LIGHT_LABELS}
            chosen={picks.light}
            onChoose={(light) =>
              onChange({ ...settings, systemTheme: { ...picks, light } })
            }
          />
          <p className="sheet-label">Dark mode</p>
          <Swatches
            label="Dark mode"
            themes={DARK_LABELS}
            chosen={picks.dark}
            onChoose={(dark) =>
              onChange({ ...settings, systemTheme: { ...picks, dark } })
            }
          />
        </>
      ) : (
        <Swatches
          label="Theme"
          themes={THEME_LABELS}
          chosen={settings.theme}
          onChoose={(theme) => onChange({ ...settings, theme })}
        />
      )}
    </>
  );
}

/** Colour theme and e-ink: the Theme sheet's body. */
export function ThemeControls({ settings, onChange }: ControlProps) {
  return (
    <>
      <ThemeChoice settings={settings} onChange={onChange} />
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
            // Only e-ink changes. It used to switch the theme to Contrast,
            // which turning it off never undid; Contrast is one tap above.
            onClick={() => onChange({ ...settings, eink })}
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
  // foliate gives a tall page one column whatever is asked.
  const wide = window.matchMedia(
    "(min-width: 48rem) and (orientation: landscape)",
  ).matches;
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
      {wide && !fixedLayout && settings.flow === "paginated" && (
        <ColumnControls settings={settings} onChange={onChange} />
      )}
      <VolumeKeyControls settings={settings} onChange={onChange} />
      <OrientationControls settings={settings} onChange={onChange} />
      <SheetMore hint="Taps, animation, status line">
        <TurnControls settings={settings} onChange={onChange} />
        <KeepAwakeControl settings={settings} onChange={onChange} />
        <p className="sheet-label">Status line</p>
        <StatusControls
          settings={settings}
          onChange={onChange}
          fixedLayout={fixedLayout}
        />
      </SheetMore>
    </Sheet>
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

/** Android only; renders nothing elsewhere. */
export function OrientationControls(props: ControlProps) {
  if (!isAndroid) return null;
  return (
    <>
      <p className="sheet-label">Orientation while reading</p>
      <Choices
        {...props}
        setting="orientation"
        options={[
          ["auto", "Follow phone"],
          ["portrait", "Portrait"],
          ["landscape", "Landscape"],
        ]}
      />
    </>
  );
}
