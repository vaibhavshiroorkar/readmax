// What a group offers when held (or right-clicked) in the side menu or as a
// tile, and from the chips on its own page: open, rename, delete.
import { useState, type ReactNode } from "react";
import { findGroup, type GroupNode } from "../groupTree";
import { deleteGroup, renameGroup } from "../library";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { DeleteGroupSheet, RenameGroupSheet } from "./GroupSheets";
import type { RunChange } from "./GroupView";

export type GroupStep = "menu" | "rename" | "delete";

interface Options {
  tree: GroupNode[];
  /** The path of the group on screen, if one is. */
  viewing: string | null;
  run: RunChange;
  onOpen: (path: string) => void;
  /** The group on screen was deleted. */
  onGone: () => void;
}

export interface GroupMenu {
  show: (path: string, step?: GroupStep) => void;
  sheets: ReactNode;
}

/** True when `path` is `root` or inside it, ignoring case. */
function within(path: string | null, root: string): boolean {
  const p = path?.toLowerCase();
  const r = root.toLowerCase();
  return p === r || (p?.startsWith(`${r}/`) ?? false);
}

export function useGroupMenu(o: Options): GroupMenu {
  const [open, setOpen] = useState<{ path: string; step: GroupStep } | null>(
    null,
  );
  const sheet = usePresence(open);
  const node = sheet.shown ? findGroup(o.tree, sheet.shown.path) : null;
  const close = () => setOpen(null);
  const step = (s: GroupStep) => {
    if (node) setOpen({ path: node.path, step: s });
  };

  function rename(from: GroupNode, to: string) {
    close();
    o.run(
      () => renameGroup(from.path, to),
      `Renamed to ${to}.`,
      () => {
        // The group on screen, or one inside it, has a new path.
        if (o.viewing && within(o.viewing, from.path))
          o.onOpen(to + o.viewing.slice(from.path.length));
      },
    );
  }

  function remove(target: GroupNode, subgroups: boolean) {
    close();
    o.run(
      () => deleteGroup(target.path, subgroups),
      `Deleted ${target.name}.`,
      () => {
        if (within(o.viewing, target.path)) o.onGone();
      },
    );
  }

  const sheets = node && sheet.shown && (
    <>
      {sheet.shown.step === "menu" && (
        <Sheet title={node.path} onClose={close} leaving={sheet.leaving}>
          <button
            className="sheet-option"
            onClick={() => {
              close();
              o.onOpen(node.path);
            }}
          >
            <Icon name="shelf" size={24} />
            <span>Open</span>
          </button>
          <button className="sheet-option" onClick={() => step("rename")}>
            <Icon name="text" size={24} />
            <span>Rename or move</span>
          </button>
          <button className="sheet-option" onClick={() => step("delete")}>
            <Icon name="close" size={24} />
            <span>Delete</span>
          </button>
        </Sheet>
      )}
      {sheet.shown.step === "rename" && (
        <RenameGroupSheet
          node={node}
          leaving={sheet.leaving}
          onClose={close}
          onRename={(to) => rename(node, to)}
        />
      )}
      {sheet.shown.step === "delete" && (
        <DeleteGroupSheet
          node={node}
          leaving={sheet.leaving}
          onClose={close}
          onDelete={(subgroups) => remove(node, subgroups)}
        />
      )}
    </>
  );

  return {
    show: (path, s = "menu") => setOpen({ path, step: s }),
    sheets,
  };
}
