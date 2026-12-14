import type { GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import "./groups.css";

/** The path to the opened group (Library > Fiction > Fantasy). Groups
 *  themselves are tiles in the grid (GroupTile.tsx); New group is in the +
 *  menu and a group's options are on holding its tile. A parent level is a
 *  drop target: a book or a tile dropped on it moves there. */
export function GroupPath({
  current,
  onAll,
  onOpen,
}: {
  current: GroupNode | null;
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
          Library
        </button>
        {levels.map((level, i) => {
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
