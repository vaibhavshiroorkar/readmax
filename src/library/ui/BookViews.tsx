import type { BookEntry } from "../books";
import type { CoverDirs } from "../library";
import { displayTitle } from "../query";
import { BookGrid } from "./BookGrid";
import { DragLayer } from "./DragLayer";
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
  run,
}: {
  lv: LibraryView;
  dir: CoverDirs;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  selected: ReadonlySet<string>;
  onSelect: (b: BookEntry, range: string[] | null) => void;
  run: RunChange;
}) {
  const { sections, shown, search, visible } = lv;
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
    run,
  });
  const grid = (books: BookEntry[]) => (
    <BookGrid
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
  if (shown.length === 0)
    return (
      <p className="hint">{search ? "No matching books." : "No books yet."}</p>
    );

  return (
    <>
      <DragLayer drag={drag} from={lv.node} tree={lv.tree} run={run} />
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
        : grid(shown)}
    </>
  );
}
