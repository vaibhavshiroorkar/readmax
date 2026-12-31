import type { ReactNode } from "react";
import { Icon } from "../../ui/Icon";
import type { LibraryView } from "./useLibraryView";

export function LibraryAppBar({
  lv,
  onMenu,
  path,
  onBack,
  end,
}: {
  lv: LibraryView;
  onMenu: () => void;
  /** Inside a group, its path takes the title's place, so opening a group
   *  adds no row and nothing below moves. */
  path?: ReactNode;
  /** One level up, on a page inside another. */
  onBack?: { label: string; run: () => void };
  /** A button at the end of the bar. */
  end?: ReactNode;
}) {
  const { view, setView } = lv;
  // A settings category steps back to the list. Account is a drawer entry of
  // its own, so it has no back button.
  const inCategory =
    view.kind === "settings" &&
    view.category !== undefined &&
    view.category !== "account";
  const back =
    onBack ??
    (inCategory
      ? { label: "Back to Settings", run: () => setView({ kind: "settings" }) }
      : null);
  return (
    <header className="appbar">
      <button
        className="icon-btn appbar-menu"
        aria-label="Open the menu"
        onClick={onMenu}
      >
        <Icon name="menu" size={24} />
      </button>
      {back && (
        <button className="icon-btn" aria-label={back.label} onClick={back.run}>
          <Icon name="back" size={24} />
        </button>
      )}
      {path ?? <h1>{lv.title}</h1>}
      {end}
    </header>
  );
}
