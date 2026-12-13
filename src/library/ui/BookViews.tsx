// The library's book pages: group tiles, an opened group, or a grid.
import type { BookEntry } from "../books";
import { GROUP_BY_LABELS, keyPath, type GroupBy } from "../grouping";
import { displayTitle } from "../query";
import { BookGrid, GroupGrid } from "./BookGrid";
import { DragLayer } from "./DragLayer";
import type { GroupStep } from "./GroupMenu";
import { GroupView, type RunChange } from "./GroupView";
import { useBookDrag } from "./useBookDrag";
import type { LibraryView } from "./useLibraryView";

/** Dragging makes and fills your own groups, so it is on only where those
 *  show: All books by None or Groups, and inside a group. */
function canDrag(lv: LibraryView, selecting: boolean): boolean {
  if (lv.search || selecting) return false;
  if (lv.node) return true;
  return lv.view.kind === "all" && (lv.by === "none" || lv.by === "groups");
}

export function BookViews({
  lv,
  dir,
  onOpen,
  onDetails,
  selected,
  onSelect,
  run,
  onGroupMenu,
}: {
  lv: LibraryView;
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  selected: ReadonlySet<string>;
  onSelect: (b: BookEntry, range: string[] | null) => void;
  run: RunChange;
  onGroupMenu: (path: string, step?: GroupStep) => void;
}) {
  const { tiles, shown, search, by } = lv;
  const draggable = canDrag(lv, selected.size > 0);
  const bookOf = (hash: string) => lv.books.find((b) => b.hash === hash);
  const drag = useBookDrag({
    enabled: draggable,
    from: lv.node,
    tree: lv.tree,
    title: (hash) => {
      const b = bookOf(hash);
      return b ? displayTitle(b) : "the book";
    },
    onSelect: (hash) => {
      const b = bookOf(hash);
      if (b) onSelect(b, null);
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
      onSelect={onSelect}
      longPressDrags={draggable}
    />
  );
  return (
    <>
      <DragLayer drag={drag} from={lv.node} tree={lv.tree} run={run} />
      {page()}
    </>
  );

  function page() {
    // A search inside a group lists matching books, like any other search.
    if (lv.node && !search)
      return (
        <GroupView
          lv={lv}
          node={lv.node}
          dir={dir}
          grid={grid}
          onGroupMenu={onGroupMenu}
        />
      );
    if (tiles)
      return (
        <>
          <section className="shelf-section" aria-labelledby="groups-head">
            <h2 id="groups-head">
              {GROUP_BY_LABELS[by]}{" "}
              <span className="count">{tiles.groups.length}</span>
            </h2>
            <GroupGrid
              groups={tiles.groups}
              dir={dir}
              onMenu={
                by === "groups" ? (g) => onGroupMenu(keyPath(g.key)) : undefined
              }
              onPick={(g) =>
                lv.setView({
                  kind: "group",
                  by: by as Exclude<GroupBy, "none">,
                  key: g.key,
                })
              }
            />
          </section>
          {tiles.rest.length > 0 && (
            <section className="shelf-section" aria-labelledby="rest-head">
              <h2 id="rest-head">
                {tiles.restLabel}{" "}
                <span className="count">{tiles.rest.length}</span>
              </h2>
              {grid(tiles.rest)}
            </section>
          )}
        </>
      );
    if (shown.length === 0)
      return (
        <p className="hint">
          {search ? `Nothing matches "${search}".` : "Nothing here yet."}
        </p>
      );
    return grid(shown);
  }
}
