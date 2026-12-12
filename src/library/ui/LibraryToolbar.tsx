// Under the app bar: the search field, then the Group and Sort chips.
import { GROUP_BY_LABELS, type GroupBy } from "../grouping";
import { SORT_LABELS, type SortKey } from "../query";
import { Icon } from "../../ui/Icon";
import type { LibraryView } from "./useLibraryView";

export function LibraryToolbar({
  lv,
  showSort,
}: {
  lv: LibraryView;
  showSort: boolean;
}) {
  const { view, search, groupBy, sort } = lv;
  return (
    <>
      <label className="search-field">
        <Icon name="search" />
        <input
          type="search"
          value={search}
          placeholder="Search title, author, series, tag"
          aria-label="Search the library"
          onChange={(e) => lv.setSearch(e.target.value)}
        />
      </label>
      {showSort && (
        <div className="chips" role="group" aria-label="Sort by">
          {view.kind === "all" && !search && (
            <label
              className="chip group-chip"
              data-on={groupBy !== "none" || undefined}
            >
              Group:
              <select
                value={groupBy}
                aria-label="Group by"
                onChange={(e) => lv.setGroupBy(e.target.value as GroupBy)}
              >
                {Object.entries(GROUP_BY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {Object.entries(SORT_LABELS).map(([k, label]) => (
            <button
              key={k}
              className="chip"
              aria-pressed={sort === k}
              onClick={() => lv.setSort(k as SortKey)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
