import "./toggle.css";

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
