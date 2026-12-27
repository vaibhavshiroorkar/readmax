// The one layout every Settings and Account page uses: a small heading over
// a card, and in it five kinds of control and no others: a main, a quiet and
// a danger button (Button), a row that opens a page or expands in place
// (OpenRow, Expand), and a switch (ui/Toggle.tsx). settings.css draws the
// lines between rows, so the reader sheets' controls need no settings-only
// copy.
import { useState, type ComponentProps, type ReactNode } from "react";
import { Icon, type IconName } from "../ui/Icon";

export function Section({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="settings-section">
      {title && <h2 className="settings-heading">{title}</h2>}
      <div className="settings-card settings-fields">{children}</div>
    </section>
  );
}

/** `main`: the page's one next step. `danger`: it removes something. */
export function Button({
  kind = "quiet",
  ...props
}: { kind?: "main" | "quiet" | "danger" } & Omit<
  ComponentProps<"button">,
  "className"
>) {
  return <button className={`settings-btn settings-btn-${kind}`} {...props} />;
}

interface RowProps {
  label: ReactNode;
  hint?: ReactNode;
  icon?: IconName;
}

function RowText({ label, hint, icon }: RowProps) {
  return (
    <>
      {icon && <Icon name={icon} size={22} />}
      <span className="settings-row-text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </>
  );
}

/** A row that opens a page or a step. */
export function OpenRow({
  count = 0,
  onClick,
  ...text
}: RowProps & {
  /** Things to fix; 0 shows nothing. */
  count?: number;
  onClick: () => void;
}) {
  return (
    <button className="settings-row" onClick={onClick}>
      <RowText {...text} />
      {count > 0 && (
        <span className="count" aria-label={`${count} to fix`}>
          {count}
        </span>
      )}
      <Icon name="chevron" size={20} />
    </button>
  );
}

/** A row that opens in place, inside the card it belongs to. */
export function Expand({
  open = false,
  children,
  ...text
}: RowProps & {
  /** Open at first; after that the user's. */
  open?: boolean;
  children: ReactNode;
}) {
  // Read once: a controlled `open` would close it again on each render.
  const [initial] = useState(open);
  return (
    <details className="settings-expand" open={initial}>
      <summary className="settings-row">
        <RowText {...text} />
        <Icon name="chevron" size={20} />
      </summary>
      <div className="settings-fields">{children}</div>
    </details>
  );
}

/** Text with its buttons beside it, or under it where they do not fit. */
export function ActionRow({
  label,
  hint,
  children,
  ...rest
}: {
  label: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
} & Pick<ComponentProps<"div">, "role">) {
  return (
    <div className="settings-item settings-action" {...rest}>
      <span className="settings-row-text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {children && <div className="settings-actions">{children}</div>}
    </div>
  );
}
