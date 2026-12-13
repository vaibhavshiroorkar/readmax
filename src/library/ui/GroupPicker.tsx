// Picks the group selected books go to, or makes one from the typed name.
// With no text it shows the whole tree; typing filters by path.
import { useState, type CSSProperties } from "react";
import type { GroupNode } from "../groupTree";
import { pickGroup } from "../selection";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import "./groups.css";

export function GroupPicker({
  title,
  nodes,
  leaving,
  onPick,
  onCreate,
  onClose,
}: {
  title: string;
  /** The flattened tree. */
  nodes: GroupNode[];
  leaving: boolean;
  onPick: (node: GroupNode) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const { matches, exact, name, canCreate } = pickGroup(nodes, typed);
  const filtering = typed.trim() !== "";
  return (
    // A short list fits a short sheet; a long one gets room to scroll.
    <Sheet
      title={title}
      onClose={onClose}
      leaving={leaving}
      tall={nodes.length > 5}
    >
      <input
        className="group-filter"
        value={typed}
        placeholder="Find or name a group, / to nest"
        aria-label="Find or name a group"
        enterKeyHint="done"
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          if (exact) onPick(exact);
          else if (canCreate) onCreate(name);
        }}
      />
      {canCreate && (
        <button className="sheet-option" onClick={() => onCreate(name)}>
          <Icon name="plus" size={24} />
          <span>New group &quot;{name}&quot;</span>
        </button>
      )}
      {matches.map((g) => (
        <button
          key={g.path}
          className="sheet-option group-depth"
          style={{ "--depth": filtering ? 0 : g.depth } as CSSProperties}
          onClick={() => onPick(g)}
        >
          <Icon name="shelf" size={24} />
          <span>{filtering ? g.path : g.name}</span>
        </button>
      ))}
      {nodes.length === 0 && !canCreate && (
        <p className="hint">No groups yet. Type a name to make one.</p>
      )}
    </Sheet>
  );
}
