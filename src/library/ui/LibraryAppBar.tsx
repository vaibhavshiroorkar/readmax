import { Icon } from "../../ui/Icon";
import type { LibraryView } from "./useLibraryView";

export function LibraryAppBar({
  lv,
  onMenu,
}: {
  lv: LibraryView;
  onMenu: () => void;
}) {
  const { view, setView } = lv;
  const inPreferences = view.kind === "settings" && view.category !== "account";
  const backToAccount = view.kind === "settings" && view.category === undefined;
  return (
    <header className="appbar">
      <button
        className="icon-btn appbar-menu"
        aria-label="Open the menu"
        onClick={onMenu}
      >
        <Icon name="menu" size={24} />
      </button>
      {inPreferences && (
        <button
          className="icon-btn"
          aria-label={backToAccount ? "Back to Account" : "Back to Settings"}
          onClick={() =>
            setView({
              kind: "settings",
              category: backToAccount ? "account" : undefined,
            })
          }
        >
          <Icon name="back" size={24} />
        </button>
      )}
      <h1>{lv.title}</h1>
    </header>
  );
}
