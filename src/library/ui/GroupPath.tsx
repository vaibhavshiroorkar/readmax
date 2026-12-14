import { useEffect, useRef, useState } from "react";
import { groupPath, type GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import { usePresence } from "../../ui/presence";
import { useHold } from "./useHold";
import "./groups.css";

export function GroupTabs({
  tree,
  current,
  onAll,
  onOpen,
  onCreate,
  onMenu,
}: {
  tree: GroupNode[];
  current: GroupNode | null;
  onAll: () => void;
  onOpen: (path: string) => void;
  onCreate: (path: string) => void;
  onMenu: (path: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const newGroup = usePresence(creating || null);
  const hold = useHold();
  const tabs = useRef<HTMLDivElement>(null);
  const path = groupPath(name);

  const branch: GroupNode[] = [];
  let siblings = tree;
  for (const level of current?.path.split("/") ?? []) {
    const child = siblings.find((node) => node.name === level);
    if (!child) break;
    branch.push(child);
    siblings = child.children;
  }

  useEffect(() => {
    for (const strip of tabs.current?.querySelectorAll(".group-tab-strip") ??
      []) {
      const active = strip.querySelector('[aria-current="page"]');
      if (!active) continue;
      const tab = active.getBoundingClientRect();
      const row = strip.getBoundingClientRect();
      if (tab.right > row.right) strip.scrollLeft += tab.right - row.right;
      else if (tab.left < row.left) strip.scrollLeft -= row.left - tab.left;
    }
  }, [current?.path]);

  function tab(node: GroupNode, active: boolean) {
    return (
      <button
        key={node.path}
        className="group-tab"
        title={node.path}
        data-group={node.path}
        aria-current={active ? "page" : undefined}
        onClick={() => onOpen(node.path)}
        {...hold(() => onMenu(node.path))}
      >
        {node.name}
      </button>
    );
  }

  return (
    <>
      <div className="group-tabs" ref={tabs}>
        <div className="group-tab-row">
          <nav className="group-tab-strip" aria-label="Book groups">
            <button
              className="group-tab"
              aria-current={current ? undefined : "page"}
              onClick={onAll}
            >
              All books
            </button>
            {tree.map((node) => tab(node, branch[0] === node))}
          </nav>
          <button
            className="group-tab-action"
            onClick={() => {
              setName("");
              setCreating(true);
            }}
          >
            New group
          </button>
          {current && (
            <button
              className="group-tab-action group-tab-options"
              title={`Options for ${current.name}`}
              aria-label={`Options for ${current.name}`}
              onClick={() => onMenu(current.path)}
            >
              <Icon name="more" size={20} />
            </button>
          )}
        </div>
        {branch.map(
          (node, index) =>
            node.children.length > 0 && (
              <nav
                className="group-tab-strip group-tab-children"
                aria-label={`Groups in ${node.name}`}
                key={node.path}
              >
                <button
                  className="group-tab"
                  aria-label={`Books in ${node.name}`}
                  data-group={node.path}
                  aria-current={current === node ? "page" : undefined}
                  onClick={() => onOpen(node.path)}
                >
                  Books
                </button>
                {node.children.map((child) =>
                  tab(child, branch[index + 1] === child),
                )}
              </nav>
            ),
        )}
      </div>
      {newGroup.shown && (
        <Sheet
          title="New group"
          leaving={newGroup.leaving}
          onClose={() => setCreating(false)}
        >
          <form
            className="group-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!path) return;
              setCreating(false);
              onCreate(path);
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
            <button type="submit" className="primary" disabled={!path}>
              Create group
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
