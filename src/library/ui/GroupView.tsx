// One of your own groups, opened: the path back up, Rename and Delete, its
// subgroups as tiles, then the books placed directly in it.
import type { ReactNode } from "react";
import type { BookEntry } from "../books";
import { keyPath } from "../grouping";
import type { GroupNode } from "../groupTree";
import { GroupGrid } from "./BookGrid";
import type { GroupStep } from "./GroupMenu";
import type { LibraryView } from "./useLibraryView";
import "./groups.css";

/** Applies a change, reloads the library, says `done`, then runs `after`. */
export type RunChange = (
  change: () => Promise<void>,
  done: string,
  after?: () => void,
) => void;

/** "Fiction/Fantasy/Epic" gives ["Fiction", "Fiction/Fantasy"]. */
function ancestors(path: string): string[] {
  const levels = path.split("/");
  return levels.slice(1).map((_, i) => levels.slice(0, i + 1).join("/"));
}

/** The groups above this one, each a link: "Fiction / Fantasy". */
export function GroupCrumbs({
  node,
  onOpen,
}: {
  node: GroupNode;
  onOpen: (path: string) => void;
}) {
  return (
    <nav className="group-crumbs" aria-label="Inside">
      {ancestors(node.path).map((p) => (
        <button key={p} className="link" onClick={() => onOpen(p)}>
          {p.slice(p.lastIndexOf("/") + 1)}
        </button>
      ))}
    </nav>
  );
}

export function GroupView({
  lv,
  node,
  dir,
  grid,
  onGroupMenu,
}: {
  lv: LibraryView;
  node: GroupNode;
  dir: string;
  grid: (books: BookEntry[]) => ReactNode;
  /** Rename and Delete, here or held on a subgroup tile (GroupMenu). */
  onGroupMenu: (path: string, step?: GroupStep) => void;
}) {
  const { subgroups, shown } = lv;

  return (
    <>
      <div className="chips group-actions">
        <button
          className="chip"
          onClick={() => onGroupMenu(node.path, "rename")}
        >
          Rename
        </button>
        <button
          className="chip"
          onClick={() => onGroupMenu(node.path, "delete")}
        >
          Delete
        </button>
      </div>
      {subgroups.length > 0 && (
        <section className="shelf-section" aria-labelledby="subgroups-head">
          <h2 id="subgroups-head">
            Groups <span className="count">{subgroups.length}</span>
          </h2>
          <GroupGrid
            groups={subgroups}
            dir={dir}
            onPick={(g) => lv.openGroup(keyPath(g.key))}
            onMenu={(g) => onGroupMenu(keyPath(g.key))}
          />
        </section>
      )}
      {shown.length > 0 &&
        (subgroups.length > 0 ? (
          <section className="shelf-section" aria-labelledby="direct-head">
            <h2 id="direct-head">
              In {node.name} <span className="count">{shown.length}</span>
            </h2>
            {grid(shown)}
          </section>
        ) : (
          grid(shown)
        ))}
      {shown.length === 0 && subgroups.length === 0 && (
        <p className="hint">
          No books yet. Select books in the library, then Add to group.
        </p>
      )}
    </>
  );
}
