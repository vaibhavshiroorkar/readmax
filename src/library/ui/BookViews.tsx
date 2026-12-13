// The library's book pages: group tiles, an opened group, or a grid.
import type { BookEntry } from "../books";
import { GROUP_BY_LABELS, type GroupBy } from "../grouping";
import { BookGrid, GroupGrid } from "./BookGrid";
import { GroupView, type RunChange } from "./GroupView";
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
  dir: string;
  onOpen: (b: BookEntry) => void;
  onDetails: (b: BookEntry) => void;
  selected: ReadonlySet<string>;
  onSelect: (b: BookEntry, range: string[] | null) => void;
  run: RunChange;
}) {
  const { tiles, shown, search, by } = lv;
  const grid = (books: BookEntry[]) => (
    <BookGrid
      books={books}
      dir={dir}
      onOpen={onOpen}
      onDetails={onDetails}
      selected={selected}
      onSelect={onSelect}
    />
  );

  // A search inside a group lists matching books, like any other search.
  if (lv.node && !search)
    return <GroupView lv={lv} node={lv.node} dir={dir} grid={grid} run={run} />;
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
