// The reader's bottom sheets: contents, text, theme and layout.
import { useEffect, useRef, useState } from "react";
import { REFRESH_CHOICES } from "../engine/eink";
import { Sheet } from "../../ui/Sheet";
import { isAndroid } from "../../ui/platform";
import type { TocItem } from "../engine/foliate";
import {
  RANGES,
  userFamily,
  type BuiltInFont,
  type ReaderSettings,
  type ThemeName,
} from "../settings/settings";
import { logFailure } from "../../util/log";
import {
  addUserFont,
  cssFamily,
  families,
  pickFont,
  removeUserFamily,
  type FontFile,
} from "../settings/userFonts";
import { THEMES } from "../settings/themes";

type Change = (settings: ReaderSettings) => void;

export function TocSheet({
  toc,
  currentHref,
  onSelect,
  onClose,
  leaving,
}: {
  toc: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
  onClose: () => void;
  leaving?: boolean;
}) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="location"]')
      ?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <Sheet title="Contents" tall onClose={onClose} leaving={leaving}>
      {toc.length === 0 ? (
        <p className="sheet-empty">This book has no table of contents.</p>
      ) : (
        <ol className="toc-list" ref={list}>
          <TocItems items={toc} currentHref={currentHref} onSelect={onSelect} />
        </ol>
      )}
    </Sheet>
  );
}

function TocItems({
  items,
  currentHref,
  onSelect,
  depth = 0,
}: {
  items: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
  depth?: number;
}) {
  return items.map((item, i) => (
    <li key={`${item.href}-${i}`}>
      <button
        className="toc-item"
        style={{ paddingLeft: `${0.75 + depth}rem` }}
        aria-current={item.href === currentHref ? "location" : undefined}
        onClick={() => onSelect(item.href)}
      >
        {item.label.trim() || "Untitled"}
      </button>
      {item.subitems?.length ? (
        <ol>
          <TocItems
            items={item.subitems}
            currentHref={currentHref}
            onSelect={onSelect}
            depth={depth + 1}
          />
        </ol>
      ) : null}
    </li>
  ));
}

export const FONTS: [BuiltInFont, string, string][] = [
  ["garamond", "Garamond", '"EB Garamond Variable", Georgia, serif'],
  ["literata", "Literata", '"Literata Variable", Georgia, serif'],
  ["publisher", "Book", "Georgia, serif"],
  ["serif", "Serif", 'Georgia, "Times New Roman", serif'],
  ["sans", "Sans", "system-ui, Roboto, sans-serif"],
];

const SPACING: [number, string][] = [
  [1.3, "Tight"],
  [1.5, "Normal"],
  [1.8, "Loose"],
];

/** The spacing preset closest to a stored line height. */
export function nearestSpacing(lineHeight: number): number {
  return SPACING.reduce(
    (best, [v]) =>
      Math.abs(v - lineHeight) < Math.abs(best - lineHeight) ? v : best,
    SPACING[0][0],
  );
}

interface TextProps {
  settings: ReaderSettings;
  onChange: Change;
  userFonts: readonly FontFile[];
  onFontsChange: (files: readonly FontFile[]) => void;
}

export function TextSheet({
  onClose,
  leaving,
  ...props
}: TextProps & { onClose: () => void; leaving?: boolean }) {
  return (
    <Sheet title="Text" onClose={onClose} leaving={leaving}>
      <TextControls {...props} />
    </Sheet>
  );
}

/** Font, size, spacing, margins and alignment: the Text sheet's body, also
 *  shown on the Settings page. */
export function TextControls({
  settings,
  onChange,
  userFonts,
  onFontsChange,
}: TextProps) {
  const set = <K extends keyof ReaderSettings>(k: K, v: ReaderSettings[K]) =>
    onChange({ ...settings, [k]: v });
  const [fontError, setFontError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const added = families(userFonts);
  const chosenUser = userFamily(settings.font);
  const removable = chosenUser !== null && added.includes(chosenUser);

  async function addFont() {
    setFontError(null);
    setBusy(true);
    try {
      const font = await pickFont();
      if (!font) return;
      onFontsChange(await addUserFont(font));
      set("font", `user:${font.family}`);
    } catch (error) {
      setFontError(logFailure("FONTS add failed", error));
    } finally {
      setBusy(false);
    }
  }

  async function removeFamily(family: string) {
    setFontError(null);
    setBusy(true);
    try {
      onFontsChange(await removeUserFamily(family));
      set("font", "garamond");
    } catch (error) {
      setFontError(logFailure("FONTS remove failed", error));
    } finally {
      setBusy(false);
    }
  }
  const spacing = nearestSpacing(settings.lineHeight);
  const wide = window.matchMedia("(min-width: 48rem)").matches;
  return (
    <>
      <p className="sheet-label">Font</p>
      <div className="font-cards">
        {FONTS.map(([value, label, family]) => (
          <button
            key={value}
            className="font-card"
            aria-pressed={settings.font === value}
            onClick={() => set("font", value)}
          >
            <span style={{ fontFamily: family }}>Aa</span>
            {label}
          </button>
        ))}
        {added.map((family) => (
          <button
            key={`user:${family}`}
            className="font-card"
            aria-pressed={settings.font === `user:${family}`}
            onClick={() => set("font", `user:${family}`)}
          >
            <span
              style={{ fontFamily: `${cssFamily(family)}, Georgia, serif` }}
            >
              Aa
            </span>
            <small className="font-card-name">{family}</small>
          </button>
        ))}
        <button
          className="font-card font-card-add"
          onClick={() => void addFont()}
          disabled={busy}
        >
          <span aria-hidden="true">+</span>
          Add font
        </button>
      </div>
      {removable && (
        <p className="font-added">
          {chosenUser} is a font you added.{" "}
          <button onClick={() => void removeFamily(chosenUser)} disabled={busy}>
            Remove it
          </button>
        </p>
      )}
      {fontError && (
        <p className="font-error" role="alert">
          {fontError}
        </p>
      )}
      <Slider
        label="Size"
        value={settings.fontSize}
        range={RANGES.fontSize}
        shown={`${settings.fontSize}%`}
        onChange={(v) => set("fontSize", v)}
      />
      <p className="sheet-label">Line spacing</p>
      <div className="seg">
        {SPACING.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={spacing === value}
            onClick={() => set("lineHeight", value)}
          >
            {label}
          </button>
        ))}
      </div>
      <Slider
        label="Margins"
        value={settings.margin}
        range={RANGES.margin}
        shown={`${settings.margin}%`}
        onChange={(v) => set("margin", v)}
      />
      {wide && (
        <Slider
          label="Column width"
          value={settings.maxWidth}
          range={RANGES.maxWidth}
          shown={`${settings.maxWidth}px`}
          onChange={(v) => set("maxWidth", v)}
        />
      )}
      <p className="sheet-label">Alignment</p>
      <div className="seg">
        <button
          aria-pressed={!settings.justify}
          onClick={() => set("justify", false)}
        >
          Left
        </button>
        <button
          aria-pressed={settings.justify}
          onClick={() => set("justify", true)}
        >
          Justified
        </button>
      </div>
    </>
  );
}

export function Slider({
  label,
  value,
  range: [min, max, step],
  shown,
  onChange,
}: {
  label: string;
  value: number;
  range: [number, number, number];
  shown: string;
  onChange: (v: number) => void;
}) {
  return (
    <>
      <p className="sheet-label">{label}</p>
      <div className="slider-row">
        <input
          className="slider"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output>{shown}</output>
      </div>
    </>
  );
}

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
