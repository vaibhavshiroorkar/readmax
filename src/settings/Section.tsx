// The one layout every Settings and Account page uses: a small heading over
// a rounded card. Controls go in the card as they are (a label, then its
// buttons or slider; a switch row); settings.css draws the lines between
// them, so the reader sheets' controls need no settings-only copy.
import { useState, type ReactNode } from "react";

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
      <div className="settings-card">{children}</div>
    </section>
  );
}

/** A closed card for the options few people change. */
export function More({
  title = "More",
  open = false,
  children,
}: {
  title?: string;
  /** Open at first; after that the user's. */
  open?: boolean;
  children: ReactNode;
}) {
  // Read once: a controlled `open` would close it again on each render.
  const [initial] = useState(open);
  return (
    <section className="settings-section">
      <details className="settings-card settings-more" open={initial}>
        <summary>{title}</summary>
        <div className="settings-more-body">{children}</div>
      </details>
    </section>
  );
}
