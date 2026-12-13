// The library's book pages: group tiles, an opened group, a grid, and
// Continue reading on top.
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
  const { view, tiles, home, reading, shown, search, by } = lv;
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
  const continueRow = home && reading.length > 0 && (
    <section className="shelf-section" aria-labelledby="continue-head">
      <h2 id="continue-head">Continue reading</h2>
      <BookGrid
        books={reading}
        dir={dir}
        onOpen={onOpen}
        onDetails={onDetails}
        variant="row"
      />
    </section>
  );

  // A search inside a group lists matching books, like any other search.
  if (lv.node && !search)
    return <GroupView lv={lv} node={lv.node} dir={dir} grid={grid} run={run} />;
  if (tiles) {
    if (view.kind === "series" && tiles.groups.length === 0)
      return (
        <p className="hint">
          No series yet. Readmax finds them in book metadata and in numbered
          file names.
        </p>
      );
    return (
      <>
        {continueRow}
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
                from: view.kind === "series" ? "series" : "all",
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
  }
  if (shown.length === 0)
    return (
      <p className="hint">
        {search ? `Nothing matches "${search}".` : "Nothing here yet."}
      </p>
    );
  if (!continueRow) return grid(shown);
  return (
    <>
      {continueRow}
      <section className="shelf-section" aria-labelledby="all-head">
        <h2 id="all-head">
          All books <span className="count">{shown.length}</span>
        </h2>
        {grid(shown)}
      </section>
    </>
  );
}
