// What a drag adds to the page: the "Move up a level" bar inside a group.
import type { GroupNode } from "../groupTree";
import { Icon } from "../../ui/Icon";
import type { BookDrag } from "./useBookDrag";
import "./drag.css";

export function DragLayer({
  drag,
  from,
}: {
  drag: BookDrag;
  from: GroupNode | null;
}) {
  if (!drag.dragging || !from) return null;
  return (
    <div className="drop-up" data-drop-up="">
      <Icon name="up" size={22} />
      {drag.dragging === "book" && from.depth === 0
        ? `Take out of ${from.name}`
        : "Move up a level"}
    </div>
  );
}
