// Picks the group selected books go to, or makes one from the typed name.
import { useState } from "react";
import type { Shelf } from "../library";
import { pickGroup } from "../selection";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function GroupPicker({
  title,
  shelves,
  leaving,
  onPick,
  onCreate,
  onClose,
}: {
  title: string;
  shelves: Shelf[];
  leaving: boolean;
  onPick: (shelf: Shelf) => void;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const { matches, exact, canCreate } = pickGroup(shelves, typed);
  const name = typed.trim();
  return (
    // A short list fits a short sheet; a long one gets room to scroll.
    <Sheet
      title={title}
      onClose={onClose}
      leaving={leaving}
      tall={shelves.length > 5}
    >
      <input
        className="group-filter"
        value={typed}
        placeholder="Find or name a group"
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
      {matches.map((s) => (
        <button key={s.id} className="sheet-option" onClick={() => onPick(s)}>
          <Icon name="shelf" size={24} />
          <span>{s.name}</span>
        </button>
      ))}
      {shelves.length === 0 && !canCreate && (
        <p className="hint">No groups yet. Type a name to make one.</p>
      )}
    </Sheet>
  );
}
