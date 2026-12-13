// The side menu's Groups section: your groups as a tree, collapsed below the
// first level, and a field to make a new one ("/" nests it).
import { useState, type CSSProperties } from "react";
import type { BookEntry } from "../books";
import { keyPath } from "../grouping";
import { booksUnder, type GroupNode } from "../groupTree";
import type { View } from "../query";
import { Icon } from "../../ui/Icon";
import { useHold } from "./useHold";
import "./groups.css";

/** The path of the group on screen, lowercased, or null. */
function openPath(view: View): string | null {
  return view.kind === "group" && view.by === "groups"
    ? keyPath(view.key).toLowerCase()
    : null;
}

export function GroupTree({
  tree,
  books,
  view,
  onOpen,
  onCreate,
  onMenu,
}: {
  tree: GroupNode[];
  books: BookEntry[];
  view: View;
  onOpen: (path: string) => void;
  onCreate: (name: string) => void;
  /** Long-press or right-click: the group's options (GroupMenu). */
  onMenu: (path: string) => void;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  const hold = useHold();
  // Paths the user opened, lowercased. The open group's parents show too.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const current = openPath(view);
  const isOpen = (n: GroupNode) => {
    const key = n.path.toLowerCase();
    return expanded.has(key) || (current?.startsWith(`${key}/`) ?? false);
  };
  const toggle = (n: GroupNode) => {
    const key = n.path.toLowerCase();
    const next = new Set(expanded);
    if (isOpen(n)) next.delete(key);
    else next.add(key);
    setExpanded(next);
  };

  const rows = (nodes: GroupNode[]): GroupNode[] =>
    nodes.flatMap((n) => [n, ...(isOpen(n) ? rows(n.children) : [])]);

  return (
    <>
      <div className="side-head-row">
        <h2 className="side-head">Groups</h2>
        <button
          className="side-plus"
          aria-label="New group"
          title="New group"
          onClick={() => setTyping("")}
        >
          <Icon name="plus" />
        </button>
      </div>
      <ul className="side-list">
        {rows(tree).map((n) => {
          const count = booksUnder(books, n).length;
          return (
            <li
              key={n.path}
              className="side-group"
              style={{ "--depth": n.depth } as CSSProperties}
            >
              <button
                className="side-item"
                aria-current={
                  current === n.path.toLowerCase() ? "page" : undefined
                }
                onClick={() => onOpen(n.path)}
                {...hold(() => onMenu(n.path))}
              >
                <Icon name="shelf" />
                <span className="side-label">{n.name}</span>
                {count > 0 && <span className="side-count">{count}</span>}
              </button>
              {n.children.length > 0 && (
                <button
                  className="side-twisty"
                  aria-expanded={isOpen(n)}
                  aria-label={`${isOpen(n) ? "Hide" : "Show"} groups in ${n.name}`}
                  onClick={() => toggle(n)}
                >
                  <Icon name="chevron" />
                </button>
              )}
            </li>
          );
        })}
        <li>
          {typing === null ? (
            tree.length === 0 && (
              <button
                className="side-item side-add"
                onClick={() => setTyping("")}
              >
                <Icon name="plus" />
                <span className="side-label">New group</span>
              </button>
            )
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typing.trim()) onCreate(typing);
                setTyping(null);
              }}
            >
              <input
                className="side-input"
                autoFocus
                value={typing}
                placeholder="Name, / to nest"
                aria-label="New group name"
                onChange={(e) => setTyping(e.target.value)}
                onBlur={() => setTyping(null)}
                onKeyDown={(e) => e.key === "Escape" && setTyping(null)}
              />
            </form>
          )}
        </li>
      </ul>
    </>
  );
}
