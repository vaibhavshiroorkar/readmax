import type { GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import "./groups.css";

/** The path to the opened group (Library > Fiction > Fantasy). Groups
 *  themselves are tiles in the grid (GroupTile.tsx); New group is in the +
 *  menu and a group's options are on holding its tile. A parent level is a
 *  drop target: a book or a tile dropped on it moves there. */
export function GroupPath({
  current,
  root = { label: "Library", skip: 0 },
  onAll,
  onOpen,
}: {
  current: GroupNode | null;
  /** Inside a place: the place's name, and how many levels above the
   *  place's group to leave out. */
  root?: { label: string; skip: number };
  /** Opens the root: the library, or the place. */
  onAll: () => void;
  onOpen: (path: string) => void;
}) {
  // At the top level the page title already says Library.
  if (!current) return null;
  const levels = current.path.split("/");
  return (
    <div className="group-path">
      <nav className="group-crumbs" aria-label="Group path">
        <button className="group-crumb" onClick={onAll}>
          {root.label}
        </button>
        {levels.map((level, i) => {
          if (i < root.skip) return null;
          const path = levels.slice(0, i + 1).join("/");
          const here = i === levels.length - 1;
          return (
            <span className="group-crumb-step" key={path}>
              <Icon name="chevron" size={16} />
              <button
                className="group-crumb"
                title={path}
                aria-current={here ? "page" : undefined}
                data-group={here ? undefined : path}
                onClick={() => onOpen(path)}
              >
                {level}
              </button>
            </span>
          );
        })}
      </nav>
    </div>
  );
}
