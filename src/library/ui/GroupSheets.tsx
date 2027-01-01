// Naming, renaming and deleting one of your groups. Rename and delete act on
// the whole subtree: the store does it in one transaction (store/groups.rs).
import { useState } from "react";
import { parentPath, type GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

const NAME_LABELS = {
  book: "Title",
  group: "Group name",
  list: "List name",
  row: "Row name",
};

/** A slash would nest a group. Other names can contain slashes. */
export function NameForm({
  kind,
  initial,
  action,
  onName,
  keepInitial = false,
  maxLength,
  autoFocus = true,
}: {
  kind: keyof typeof NAME_LABELS;
  initial: string;
  action: string;
  /** Called with the trimmed name, when it is not empty. */
  onName: (name: string) => void;
  /** Accept the initial name unchanged: a suggestion, not the old name. */
  keepInitial?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
}) {
  const [typed, setTyped] = useState(initial);
  const name = typed.trim();
  const ready = name !== "" && (keepInitial || name !== initial);
  return (
    <form
      className="group-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onName(name);
      }}
    >
      <input
        className="group-filter"
        value={typed}
        autoFocus={autoFocus}
        onFocus={(e) => e.target.select()}
        maxLength={maxLength}
        aria-label={NAME_LABELS[kind]}
        enterKeyHint="done"
        onChange={(e) => {
          const value = e.target.value;
          setTyped(kind === "group" ? value.replace(/\//g, "") : value);
        }}
      />
      <button className="primary" type="submit" disabled={!ready}>
        {action}
      </button>
    </form>
  );
}

const under = (parent: string | null, name: string) =>
  parent === null ? name : `${parent}/${name}`;

/** Renames the group where it is: `onRename` gets the full new path. */
export function RenameGroupSheet({
  node,
  leaving,
  onRename,
  onClose,
}: {
  node: GroupNode;
  leaving: boolean;
  onRename: (to: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Rename group" onClose={onClose} leaving={leaving}>
      <NameForm
        kind="group"
        initial={node.name}
        action="Rename"
        onName={(name) => onRename(under(parentPath(node.path), name))}
      />
    </Sheet>
  );
}

/** A new group under `parent`, named `suggested` (one level) unless
 *  changed. */
export function NewGroupSheet({
  parent,
  suggested,
  leaving,
  onCreate,
  onClose,
}: {
  parent: GroupNode | null;
  suggested: string;
  leaving: boolean;
  onCreate: (path: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title={parent ? `New group in ${parent.name}` : "New group"}
      onClose={onClose}
      leaving={leaving}
    >
      <NameForm
        kind="group"
        initial={suggested}
        keepInitial
        action="Create group"
        onName={(name) => onCreate(under(parent?.path ?? null, name))}
      />
    </Sheet>
  );
}

export function DeleteGroupSheet({
  node,
  leaving,
  onDelete,
  onClose,
}: {
  node: GroupNode;
  leaving: boolean;
  onDelete: (subgroups: boolean) => void;
  onClose: () => void;
}) {
  const n = node.children.length;
  return (
    <Sheet title={`Delete ${node.name}?`} onClose={onClose} leaving={leaving}>
      <p className="hint">Books stay in the library.</p>
      {n === 0 ? (
        <button className="sheet-option" onClick={() => onDelete(true)}>
          <Icon name="close" size={24} />
          <span>Delete group</span>
        </button>
      ) : (
        <>
          <button className="sheet-option" onClick={() => onDelete(false)}>
            <Icon name="shelf" size={24} />
            <span>
              Keep its subgroups
              <small>They move up a level.</small>
            </span>
          </button>
          <button className="sheet-option" onClick={() => onDelete(true)}>
            <Icon name="close" size={24} />
            <span>
              Delete its subgroups too
              <small>
                {n === 1 ? "1 subgroup" : `${n} subgroups`} and the groups
                inside them.
              </small>
            </span>
          </button>
        </>
      )}
    </Sheet>
  );
}
