// Renaming and deleting one of your groups. Both act on the whole subtree:
// the store does it in one transaction (store/groups.rs).
import { useState } from "react";
import { groupPath, type GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

/** The full path is editable, so moving a group is a rename:
 *  "Fiction/Fantasy" to "Fantasy" moves it to the top. */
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
  const [typed, setTyped] = useState(node.path);
  const to = groupPath(typed);
  const changed = to !== "" && to !== node.path;
  return (
    <Sheet title="Rename group" onClose={onClose} leaving={leaving}>
      <form
        className="group-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) onRename(to);
        }}
      >
        <input
          className="group-filter"
          value={typed}
          autoFocus
          aria-label="Group name"
          enterKeyHint="done"
          onChange={(e) => setTyped(e.target.value)}
        />
        <p className="hint">
          Use / to nest: Books/Fiction puts it inside Books.
          {node.children.length > 0 && " Its subgroups move with it."}
        </p>
        <button className="primary" type="submit" disabled={!changed}>
          Rename
        </button>
      </form>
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
