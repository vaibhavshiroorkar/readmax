// New group, from the + menu: made at the level on screen. You stay there;
// the new group shows as a tile.
import { useState } from "react";
import { newGroupName } from "../drag";
import type { GroupNode } from "../groupTree";
import { createShelf } from "../library";
import { usePresence } from "../../ui/presence";
import { NewGroupSheet } from "./GroupSheets";
import type { RunChange } from "./GroupMenu";

export function useNewGroup(o: {
  tree: GroupNode[];
  /** The opened group, or null at the top level. */
  parent: GroupNode | null;
  run: RunChange;
}) {
  const [open, setOpen] = useState(false);
  const sheet = usePresence(open || null);
  const path = newGroupName(o.tree, o.parent?.path ?? null);
  const suggested = path.slice(path.lastIndexOf("/") + 1);
  return {
    show: () => setOpen(true),
    sheet: sheet.shown && (
      <NewGroupSheet
        parent={o.parent}
        suggested={suggested}
        leaving={sheet.leaving}
        onClose={() => setOpen(false)}
        onCreate={(to) => {
          setOpen(false);
          o.run(
            async () => {
              await createShelf(to);
            },
            `Made ${to.slice(to.lastIndexOf("/") + 1)}.`,
          );
        }}
      />
    ),
  };
}
