// The Text sheet and its controls (font, size, spacing, margins, alignment),
// also shown on the Settings page.
import { useState } from "react";
import { Sheet } from "../../ui/Sheet";
import { logFailure } from "../../util/log";
import {
  RANGES,
  userFamily,
  type BuiltInFont,
  type ReaderSettings,
} from "../settings/settings";
import {
  addUserFont,
  cssFamily,
  families,
  pickFont,
  removeUserFamily,
  type FontFile,
} from "../settings/userFonts";
import type { Change } from "./ReaderSheets";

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
        {!__WEB__ && (
          <button
            className="font-card font-card-add"
            onClick={() => void addFont()}
            disabled={busy}
          >
            <span aria-hidden="true">+</span>
            Add font
          </button>
        )}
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
