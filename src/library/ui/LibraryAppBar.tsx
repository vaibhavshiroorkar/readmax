// The library's top bar: the menu button on the phone, Back where a page has
// one, the title, and Add books.
import { Icon } from "../../ui/Icon";
import { GroupCrumbs } from "./GroupView";
import type { LibraryView } from "./useLibraryView";

export function LibraryAppBar({
  lv,
  noLibrary,
  onMenu,
  onAdd,
}: {
  lv: LibraryView;
  /** No folders and no books yet: the Welcome page shows. */
  noLibrary: boolean;
  onMenu: () => void;
  onAdd: () => void;
}) {
  const { view, setView } = lv;
  return (
    <header className="appbar">
      <button
        className="icon-btn appbar-menu"
        aria-label="Open the menu"
        onClick={onMenu}
      >
        <Icon name="menu" size={24} />
      </button>
      {view.kind === "settings" && view.category && (
        <button
          className="icon-btn"
          aria-label="Back to Settings"
          onClick={() => setView({ kind: "settings" })}
        >
          <Icon name="back" size={24} />
        </button>
      )}
      {view.kind === "group" && (
        <button
          className="icon-btn"
          aria-label={view.from === "series" ? "Back to series" : "Back"}
          onClick={lv.up}
        >
          <Icon name="back" size={24} />
        </button>
      )}
      {lv.node && lv.node.depth > 0 ? (
        <div className="appbar-title">
          <GroupCrumbs node={lv.node} onOpen={lv.openGroup} />
          <h1>{lv.title}</h1>
        </div>
      ) : (
        <h1>{noLibrary && view.kind !== "catalogs" ? "Readmax" : lv.title}</h1>
      )}
      {!noLibrary && view.kind !== "settings" && view.kind !== "catalogs" && (
        <button className="primary add-books" onClick={onAdd}>
          <Icon name="plus" size={22} />
          Add books
        </button>
      )}
    </header>
  );
}
