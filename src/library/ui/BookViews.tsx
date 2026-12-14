import type { ReactNode } from "react";
import type { BookEntry } from "../books";
import type { CoverDirs } from "../library";
import { displayTitle } from "../query";
import { BookGrid } from "./BookGrid";
import { DragLayer } from "./DragLayer";
import { GroupTiles } from "./GroupTile";
import type { RunChange } from "./GroupMenu";
import { useBookDrag } from "./useBookDrag";
import type { LibraryView } from "./useLibraryView";

export function BookViews({
  lv,
  dir,
  onOpen,
  onDetails,
  selected,
  onSelect,
  onGroupMenu,
  run,
}: {
  lv: LibraryView;
  dir: CoverDirs;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  selected: ReadonlySet<string>;
  onSelect: (b: BookEntry, range: string[] | null) => void;
  onGroupMenu: (path: string) => void;
  run: RunChange;
}) {
  const { sections, shown, tiles, search, visible } = lv;
  const draggable =
    !search &&
    selected.size === 0 &&
    (lv.view.kind === "all" || lv.node !== null);
  const bookOf = (hash: string) => lv.books.find((book) => book.hash === hash);
  const drag = useBookDrag({
    enabled: draggable,
    from: lv.node,
    tree: lv.tree,
    reorder: lv.sort === "manual" ? lv.reorder : undefined,
    title: (hash) => {
      const book = bookOf(hash);
      return book ? displayTitle(book) : "the book";
    },
    onSelect: (hash) => {
      const book = bookOf(hash);
      if (book) onSelect(book, null);
    },
    onTileMenu: onGroupMenu,
    run,
  });
  const tileItems = tiles.length > 0 && (
    <GroupTiles
      tiles={tiles}
      dir={dir}
      onOpen={lv.openGroup}
      onMenu={onGroupMenu}
      longPressDrags={draggable}
    />
  );
  const grid = (books: BookEntry[], lead?: ReactNode) => (
    <BookGrid
      lead={lead}
      books={books}
      dir={dir}
      onOpen={onOpen}
      onDetails={onDetails}
      selected={selected}
      order={visible}
      onSelect={onSelect}
      longPressDrags={draggable}
    />
  );
  if (shown.length === 0 && !tileItems)
    return (
      <p className="hint">
        {search
          ? "No matching books."
          : lv.node
            ? "No books in this group yet."
            : "No books yet."}
      </p>
    );

  return (
    <>
      <DragLayer drag={drag} from={lv.node} />
      {sections && tileItems && <ul className="grid">{tileItems}</ul>}
      {sections
        ? sections.map((section) => (
            <section
              className="shelf-section"
              key={section.key}
              aria-label={section.name}
              data-book-section=""
            >
              <h2>{section.name}</h2>
              {grid(section.books)}
            </section>
          ))
        : grid(shown, tileItems)}
    </>
  );
}
