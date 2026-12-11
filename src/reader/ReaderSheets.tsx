// The reader's bottom sheets: contents, text, theme and layout.
import { useEffect, useRef, useState } from "react";
import { REFRESH_CHOICES } from "./eink";
import { Sheet } from "../ui/Sheet";
import { isAndroid } from "../ui/platform";
import type { TocItem } from "./foliate";
import {
  RANGES,
  userFamily,
  type BuiltInFont,
  type ReaderSettings,
  type ThemeName,
} from "./settings";
import { logFailure } from "../util/log";
import {
  addUserFont,
  cssFamily,
  families,
  pickFont,
  removeUserFamily,
  type FontFile,
} from "./userFonts";
import { THEMES } from "./themes";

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

const FONTS: [BuiltInFont, string, string][] = [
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

export function TextSheet({
  settings,
  onChange,
  userFonts,
  onFontsChange,
  onClose,
  leaving,
}: {
  settings: ReaderSettings;
  onChange: Change;
  userFonts: readonly FontFile[];
  onFontsChange: (files: readonly FontFile[]) => void;
  onClose: () => void;
  leaving?: boolean;
}) {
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
    <Sheet title="Text" onClose={onClose} leaving={leaving}>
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
    </Sheet>
  );
}

function Slider({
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

export function ThemeSheet({
  settings,
  onChange,
  onClose,
  leaving,
}: {
  settings: ReaderSettings;
  onChange: Change;
  onClose: () => void;
  leaving?: boolean;
}) {
  return (
    <Sheet title="Theme" onClose={onClose} leaving={leaving}>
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
    </Sheet>
  );
}

export function LayoutSheet({
  settings,
  fixedLayout,
  onChange,
  onClose,
  leaving,
}: {
  settings: ReaderSettings;
  fixedLayout: boolean;
  onChange: Change;
  onClose: () => void;
  leaving?: boolean;
}) {
  const options = fixedLayout
    ? ([
        ["pageFit", "fit-page", "Whole page"],
        ["pageFit", "fit-width", "Fit width"],
      ] as const)
    : ([
        ["flow", "paginated", "Pages"],
        ["flow", "scrolled", "Scroll"],
      ] as const);
  return (
    <Sheet
      title={fixedLayout ? "Page fit" : "Layout"}
      onClose={onClose}
      leaving={leaving}
    >
      <div className="seg">
        {options.map(([key, value, label]) => (
          <button
            key={value}
            aria-pressed={settings[key] === value}
            onClick={() => onChange({ ...settings, [key]: value })}
          >
            {label}
          </button>
        ))}
      </div>
      {isAndroid && (
        <>
          <p className="sheet-label">Volume keys</p>
          <div className="seg">
            {(
              [
                [true, "Turn pages"],
                [false, "Change volume"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                aria-pressed={settings.volumeKeys === value}
                onClick={() => onChange({ ...settings, volumeKeys: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
