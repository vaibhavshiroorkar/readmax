// Options for a group: holding its tile, or right-clicking it.
import { useState, type ReactNode } from "react";
import type { BookEntry } from "../books";
import { findGroup, type GroupNode } from "../groupTree";
import type { Organizer } from "../organizer";
import { Icon } from "../../ui/Icon";
import { usePresence } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { copyGroup, removePlaceGroup, type Place } from "../places";
import { editPlaces } from "../placesStore";
import { ChoosePlace, putInPlace } from "./ChoosePlace";
import { DeleteGroupSheet, RenameGroupSheet } from "./GroupSheets";
export type RunChange = (
  change: () => Promise<void>,
  done: string,
  after?: () => void,
) => void;

type GroupStep = "menu" | "rename" | "delete" | "place";

interface Options {
  tree: GroupNode[];
  /** The books, their groups those of `tree`: copied with a group. */
  books: BookEntry[];
  /** Where Rename and Delete land: the library or the place. */
  org: Organizer;
  /** The path of the group on screen, if one is. */
  viewing: string | null;
  run: RunChange;
  onOpen: (path: string) => void;
  /** The group on screen was deleted. */
  onGone: () => void;
  /** The place on screen: the group is one of its own. */
  place: Place | null;
  /** Says what a change to a place did. */
  say: (text: string) => void;
}

export interface GroupMenu {
  show: (path: string) => void;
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
      () => o.org.renameGroup(from.path, to),
      `Renamed to ${to.slice(to.lastIndexOf("/") + 1)}.`,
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
      () => o.org.deleteGroup(target.path, subgroups),
      `Deleted ${target.name}.`,
      () => {
        if (within(o.viewing, target.path)) o.onGone();
      },
    );
  }

  const inPlace = node ? o.place : null;

  const sheets = node && sheet.shown && (
    <>
      {sheet.shown.step === "menu" && (
        <Sheet title={node.name} onClose={close} leaving={sheet.leaving}>
          <button className="sheet-option" onClick={() => step("place")}>
            <Icon name="books" size={24} />
            <span>Add to a place</span>
          </button>
          {inPlace && (
            <button
              className="sheet-option"
              onClick={() => {
                close();
                editPlaces((all) =>
                  removePlaceGroup(all, inPlace.id, node.path, Date.now()),
                );
                if (within(o.viewing, node.path)) o.onGone();
                o.say(`Took ${node.name} out of ${inPlace.name}.`);
              }}
            >
              <Icon name="up" size={24} />
              <span>
                Remove from {inPlace.name}
                <small>Its books stay in your library.</small>
              </span>
            </button>
          )}
          <button className="sheet-option" onClick={() => step("rename")}>
            <Icon name="text" size={24} />
            <span>Rename</span>
          </button>
          {!inPlace && (
            <button className="sheet-option" onClick={() => step("delete")}>
              <Icon name="close" size={24} />
              <span>Delete</span>
            </button>
          )}
        </Sheet>
      )}
      {sheet.shown.step === "place" && (
        <ChoosePlace
          leaving={sheet.leaving}
          onClose={close}
          onPick={(to) => {
            close();
            o.say(
              `Added ${node.name} to ${putInPlace(to, { folders: copyGroup(node, o.books) })}.`,
            );
          }}
        />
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
    show: (path) => setOpen({ path, step: "menu" }),
    sheets,
  };
}
