// The ... button of an open tier list: rename and delete.
import { useState } from "react";
import { NameForm } from "../library/ui/GroupSheets";
import { Icon } from "../ui/Icon";
import { usePresence } from "../ui/presence";
import { Sheet } from "../ui/Sheet";
import { deleteTierList, renameTierList } from "./api";
import { MAX_NAME, type TierList } from "./tiers";

export function useTierMenu({
  list,
  change,
  say,
  onGone,
}: {
  /** The list on screen, if one is. */
  list: TierList | null;
  change: (run: () => Promise<void>) => Promise<void>;
  say: (text: string) => void;
  /** The list on screen was deleted. */
  onGone: () => void;
}) {
  const [asked, setAsked] = useState<"menu" | "rename" | "delete" | null>(null);
  const sheet = usePresence(list && asked);
  if (!list) return { button: null, sheets: null };
  const close = () => setAsked(null);

  const rename = (name: string) => {
    close();
    void change(async () => {
      await renameTierList(list.id, name);
      say("List renamed.");
    });
  };
  const remove = () => {
    close();
    void change(async () => {
      await deleteTierList(list.id);
      onGone();
      say(`Deleted ${list.name}.`);
    });
  };

  const button = (
    <button
      className="icon-btn"
      aria-label="List actions"
      title="List actions"
      onClick={() => setAsked("menu")}
    >
      <Icon name="more" size={24} />
    </button>
  );
  const sheets = (
    <>
      {sheet.shown === "menu" && (
        <Sheet title={list.name} leaving={sheet.leaving} onClose={close}>
          <button className="sheet-option" onClick={() => setAsked("rename")}>
            <Icon name="edit" size={24} />
            <span>Rename list</span>
          </button>
          <button className="sheet-option" onClick={() => setAsked("delete")}>
            <Icon name="close" size={24} />
            <span>Delete list</span>
          </button>
        </Sheet>
      )}
      {sheet.shown === "rename" && (
        <Sheet title="Rename list" leaving={sheet.leaving} onClose={close}>
          <NameForm
            kind="list"
            initial={list.name}
            action="Rename"
            maxLength={MAX_NAME}
            onName={rename}
          />
        </Sheet>
      )}
      {sheet.shown === "delete" && (
        <Sheet
          title={`Delete ${list.name}?`}
          leaving={sheet.leaving}
          onClose={close}
        >
          <p className="hint">
            The ranking is deleted. The books stay in your library.
          </p>
          <div className="sheet-actions">
            <button autoFocus onClick={close}>
              Cancel
            </button>
            <button className="danger" onClick={remove}>
              Delete list
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
  return { button, sheets };
}
