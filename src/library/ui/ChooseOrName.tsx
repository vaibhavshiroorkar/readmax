// A sheet to pick one of the user's named things, a place or a tier list, or
// to name a new one.
import { useState } from "react";
import { Icon, type IconName } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function ChooseOrName<T extends { id: string; name: string }>({
  title,
  icon,
  items,
  newLabel,
  maxLength,
  leaving,
  onPick,
  onClose,
}: {
  title: string;
  icon: IconName;
  items: T[];
  /** What a new one is called in the field: "New place". */
  newLabel: string;
  maxLength?: number;
  leaving: boolean;
  /** Called with one of the items, or with the name of a new one. */
  onPick: (to: T | string) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const name = typed.trim();
  return (
    <Sheet
      title={title}
      onClose={onClose}
      leaving={leaving}
      tall={items.length > 5}
    >
      {items.map((item) => (
        <button
          key={item.id}
          className="sheet-option"
          onClick={() => onPick(item)}
        >
          <Icon name={icon} size={24} />
          <span>{item.name}</span>
        </button>
      ))}
      <form
        className="group-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (name) onPick(name);
        }}
      >
        <input
          className="group-filter"
          value={typed}
          placeholder={newLabel}
          aria-label={newLabel}
          maxLength={maxLength}
          enterKeyHint="done"
          onChange={(e) => setTyped(e.target.value)}
        />
        <button className="primary" type="submit" disabled={!name}>
          Add
        </button>
      </form>
    </Sheet>
  );
}
