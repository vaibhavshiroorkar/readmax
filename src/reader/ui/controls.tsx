// The rows every reader option is built from, in the reader's sheets and on
// the Settings page.
import { Toggle } from "../../ui/Toggle";
import type { ReaderSettings } from "../settings/settings";

export type Change = (settings: ReaderSettings) => void;

export interface ControlProps {
  settings: ReaderSettings;
  onChange: Change;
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

type BooleanKey = {
  [K in keyof ReaderSettings]: ReaderSettings[K] extends boolean ? K : never;
}[keyof ReaderSettings];

/** An on/off setting as a switch row. */
export function SettingToggle({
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
