import {
  RANGES,
  type FontChoice,
  type Flow,
  type PageFit,
  type ReaderSettings,
  type ThemeName,
} from "./settings";

interface SettingsPanelProps {
  settings: ReaderSettings;
  fixedLayout: boolean;
  onChange: (settings: ReaderSettings) => void;
}

export function SettingsPanel({
  settings,
  fixedLayout,
  onChange,
}: SettingsPanelProps) {
  const set = <K extends keyof ReaderSettings>(
    key: K,
    value: ReaderSettings[K],
  ) => onChange({ ...settings, [key]: value });

  return (
    <aside className="reader-panel reader-panel-right" aria-label="Settings">
      <Choice<ThemeName>
        label="Theme"
        value={settings.theme}
        options={[
          ["light", "Light"],
          ["sepia", "Sepia"],
          ["dark", "Dark"],
        ]}
        onChange={(v) => set("theme", v)}
      />
      {fixedLayout ? (
        <Choice<PageFit>
          label="Page fit"
          value={settings.pageFit}
          options={[
            ["fit-page", "Whole page"],
            ["fit-width", "Width"],
          ]}
          onChange={(v) => set("pageFit", v)}
        />
      ) : (
        <>
          <Choice<Flow>
            label="Layout"
            value={settings.flow}
            options={[
              ["paginated", "Pages"],
              ["scrolled", "Scroll"],
            ]}
            onChange={(v) => set("flow", v)}
          />
          <Choice<FontChoice>
            label="Font"
            value={settings.font}
            options={[
              ["garamond", "Garamond"],
              ["publisher", "Book"],
              ["serif", "Serif"],
              ["sans", "Sans"],
            ]}
            onChange={(v) => set("font", v)}
          />
          <Stepper
            label="Text size"
            value={settings.fontSize}
            range={RANGES.fontSize}
            format={(v) => `${v}%`}
            onChange={(v) => set("fontSize", v)}
          />
          <Stepper
            label="Line spacing"
            value={settings.lineHeight}
            range={RANGES.lineHeight}
            format={(v) => v.toFixed(1)}
            onChange={(v) => set("lineHeight", v)}
          />
          <Stepper
            label="Margins"
            value={settings.margin}
            range={RANGES.margin}
            format={(v) => `${v}%`}
            onChange={(v) => set("margin", v)}
          />
          <Stepper
            label="Column width"
            value={settings.maxWidth}
            range={RANGES.maxWidth}
            format={(v) => `${v}px`}
            onChange={(v) => set("maxWidth", v)}
          />
          <label className="setting-row">
            <span>Justify text</span>
            <input
              type="checkbox"
              checked={settings.justify}
              onChange={(e) => set("justify", e.target.checked)}
            />
          </label>
        </>
      )}
    </aside>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="setting-row" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="segmented">
        {options.map(([v, text]) => (
          <button
            key={v}
            aria-pressed={v === value}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({
  label,
  value,
  range: [min, max, step],
  format,
  onChange,
}: {
  label: string;
  value: number;
  range: [number, number, number];
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  // Round to the step so repeated float steps (0.1) do not drift.
  const go = (delta: number) => {
    const next = Math.round((value + delta) / step) * step;
    onChange(Number(Math.min(max, Math.max(min, next)).toFixed(2)));
  };
  return (
    <div className="setting-row" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="stepper">
        <button
          aria-label={`Less ${label}`}
          disabled={value <= min}
          onClick={() => go(-step)}
        >
          -
        </button>
        <output>{format(value)}</output>
        <button
          aria-label={`More ${label}`}
          disabled={value >= max}
          onClick={() => go(step)}
        >
          +
        </button>
      </div>
    </div>
  );
}
