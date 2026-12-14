import type { GroupTile as Tile } from "../groupTree";
import type { CoverDirs } from "../library";
import { Cover } from "./Cover";
import { useHold } from "./useHold";

const countLabel = (n: number) => (n === 1 ? "1 book" : `${n} books`);

/** Groups at one level, as tiles in the book grid: a 2 by 2 mosaic of their
 *  first books. A tile is a drop target for useBookDrag (`data-group`). */
export function GroupTiles({
  tiles,
  dir,
  onOpen,
  onMenu,
}: {
  tiles: Tile[];
  dir: CoverDirs;
  onOpen: (path: string) => void;
  onMenu: (path: string) => void;
}) {
  const hold = useHold();
  return tiles.map(({ node, books, count }) => (
    <li key={node.path} className="book group-tile" data-group={node.path}>
      <button
        className="book-cover"
        aria-label={`Open group ${node.name}, ${countLabel(count)}`}
        onClick={() => onOpen(node.path)}
        {...hold(() => onMenu(node.path))}
      >
        <div className="group-mosaic">
          <div className="group-mosaic-grid">
            {books.map((b) => (
              <Cover key={b.hash} book={b} dir={dir} />
            ))}
          </div>
        </div>
      </button>
      <button
        className="book-text"
        onClick={() => onOpen(node.path)}
        {...hold(() => onMenu(node.path))}
      >
        <span className="book-title">{node.name}</span>
        <span className="book-sub">{countLabel(count)}</span>
      </button>
    </li>
  ));
}
