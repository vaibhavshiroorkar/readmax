// What a drag adds to the page: the "Move up a level" bar inside a group,
// and the Rename sheet for the group a drop just made.
import { findGroup, type GroupNode } from "../groupTree";
import { renameGroup } from "../library";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { RenameGroupSheet } from "./GroupSheets";
import type { RunChange } from "./GroupMenu";
import type { BookDrag } from "./useBookDrag";
import "./drag.css";

export function DragLayer({
  drag,
  from,
  tree,
  run,
}: {
  drag: BookDrag;
  from: GroupNode | null;
  tree: GroupNode[];
  run: RunChange;
}) {
  // `renaming` is set after the reload that follows the drop, so the new
  // group is in the tree.
  const sheet = usePresence(drag.renaming);
  const node = sheet.shown ? findGroup(tree, sheet.shown) : null;
  return (
    <>
      {drag.dragging && from && (
        <div className="drop-up" data-drop-up="">
          <Icon name="up" size={22} />
          {from.depth === 0 ? `Take out of ${from.name}` : "Move up a level"}
        </div>
      )}
      {node && (
        <RenameGroupSheet
          node={node}
          leaving={sheet.leaving}
          onClose={drag.stopRenaming}
          onRename={(to) => {
            drag.stopRenaming();
            run(() => renameGroup(node.path, to), `Renamed to ${to}.`);
          }}
        />
      )}
    </>
  );
}
