import { useState } from "react";
import { groupPath, type GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import { usePresence } from "../../ui/presence";
import "./groups.css";

/** The path to the opened group (Library > Fiction > Fantasy), with New
 *  group and, inside a group, its options. Groups themselves are tiles in
 *  the grid (GroupTile.tsx). A parent level is a drop target: dropping a
 *  book on it moves the book there. */
export function GroupPath({
  current,
  onAll,
  onOpen,
  onCreate,
  onMenu,
}: {
  current: GroupNode | null;
  onAll: () => void;
  onOpen: (path: string) => void;
  onCreate: (path: string) => void;
  onMenu: (path: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const newGroup = usePresence(creating || null);
  const typed = groupPath(name);
  const levels = current ? current.path.split("/") : [];
  // New groups go inside the opened group.
  const fullPath = (n: string) => (current ? `${current.path}/${n}` : n);

  return (
    <>
      <div className="group-path">
        <nav className="group-crumbs" aria-label="Group path">
          {/* At the top level the page title already says Library. */}
          {current && (
            <button className="group-crumb" onClick={onAll}>
              Library
            </button>
          )}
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
        <button
          className="group-path-action"
          onClick={() => {
            setName("");
            setCreating(true);
          }}
        >
          New group
        </button>
        {current && (
          <button
            className="group-path-action group-path-options"
            title={`Options for ${current.name}`}
            aria-label={`Options for ${current.name}`}
            onClick={() => onMenu(current.path)}
          >
            <Icon name="more" size={20} />
          </button>
        )}
      </div>
      {newGroup.shown && (
        <Sheet
          title={current ? `New group in ${current.name}` : "New group"}
          leaving={newGroup.leaving}
          onClose={() => setCreating(false)}
        >
          <form
            className="group-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!typed) return;
              setCreating(false);
              onCreate(fullPath(typed));
            }}
          >
            <input
              className="group-filter"
              aria-label="Group name"
              placeholder="Name, / to nest"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
            <button type="submit" className="primary" disabled={!typed}>
              Create group
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
