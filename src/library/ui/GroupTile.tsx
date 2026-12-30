import type { MouseEvent } from "react";
import type { GroupTile as Tile } from "../groupTree";
import type { CoverDirs } from "../library";
import { isAndroid } from "../../ui/platform";
import { Cover } from "./Cover";
import { useHold } from "./useHold";

const countLabel = (n: number) => (n === 1 ? "1 book" : `${n} books`);

/** Places in the 2 by 2 mosaic. */
const PLACES = 4;

/** Groups at one level, as tiles in the book grid: a 2 by 2 mosaic of their
 *  first books. The count is not written under the name: up to four, every
 *  cover shows, and past that the mosaic says "+4". A tile is a drop target
 *  for useBookDrag (`data-group`), and can be dragged itself (`data-tile`). */
export function GroupTiles({
  tiles,
  dir,
  onOpen,
  onMenu,
  longPressDrags = false,
}: {
  tiles: Tile[];
  dir: CoverDirs;
  onOpen: (path: string) => void;
  onMenu: (path: string) => void;
  /** On the phone a long-press lifts the tile to drag (useBookDrag), which
   *  opens the menu if it does not move. Holding is left to the drag. */
  longPressDrags?: boolean;
}) {
  const hold = useHold();
  const options = (path: string) =>
    longPressDrags
      ? {
          onContextMenu: (e: MouseEvent) => {
            e.preventDefault();
            const touch =
              isAndroid ||
              (e.nativeEvent as PointerEvent).pointerType === "touch";
            if (!touch) onMenu(path);
          },
        }
      : hold(() => onMenu(path));
  return tiles.map(({ node, books, count }) => {
    // Past four books the last place counts the rest, like "+4" on a
    // browser's tab group, so a big group reads as big at a glance.
    const more = count > PLACES ? count - (PLACES - 1) : 0;
    const shown = more ? books.slice(0, PLACES - 1) : books;
    return (
      <li
        key={node.path}
        className="book group-tile"
        data-group={node.path}
        data-tile={node.path}
      >
        <button
          className="book-cover"
          aria-label={`Open group ${node.name}, ${countLabel(count)}`}
          onClick={() => onOpen(node.path)}
          {...options(node.path)}
        >
          <div className="group-mosaic">
            <div className="group-mosaic-grid">
              {shown.map((b) => (
                <Cover key={b.hash} book={b} dir={dir} />
              ))}
              {more > 0 && (
                <span className="group-mosaic-more" aria-hidden="true">
                  +{more}
                </span>
              )}
              {Array.from(
                { length: Math.max(0, PLACES - shown.length - (more ? 1 : 0)) },
                (_, i) => (
                  <span key={i} className="group-mosaic-empty" />
                ),
              )}
            </div>
          </div>
        </button>
        <button
          className="book-text"
          onClick={() => onOpen(node.path)}
          {...options(node.path)}
        >
          <span className="book-title">{node.name}</span>
        </button>
      </li>
    );
  });
}
