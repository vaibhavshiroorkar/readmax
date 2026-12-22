import { useState } from "react";
import { SECTION_LABELS, type SectionBy } from "../grouping";
import { SORT_LABELS, type SortKey } from "../query";
import { Icon } from "../../ui/Icon";
import { Toggle } from "../../settings/ReadingCategories";
import { Sheet } from "../../ui/Sheet";
import { usePresence } from "../../ui/presence";
import type { LibraryView } from "./useLibraryView";

export function LibraryToolbar({
  lv,
  showOptions,
}: {
  lv: LibraryView;
  showOptions: boolean;
}) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const options = usePresence(optionsOpen || null);
  const files = lv.view.kind === "files";
  return (
    <>
      <div className="library-tools">
        <label className="search-field">
          <Icon name="search" />
          <input
            type="search"
            value={lv.search}
            placeholder={files ? "Search files" : "Search books"}
            aria-label={files ? "Search files" : "Search the library"}
            onChange={(event) => lv.setSearch(event.target.value)}
          />
        </label>
        {showOptions && (
          <button
            className="icon-btn view-options"
            aria-label="Library view"
            title="Library view"
            onClick={() => setOptionsOpen(true)}
          >
            <Icon name="sort" size={22} />
          </button>
        )}
      </div>
      {showOptions && options.shown && (
        <Sheet
          title="Library view"
          leaving={options.leaving}
          onClose={() => setOptionsOpen(false)}
        >
          <div className="view-option-fields">
            <label>
              Sort
              <select
                value={lv.sort}
                onChange={(event) => lv.setSort(event.target.value as SortKey)}
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Section by
              <select
                value={lv.sectionBy}
                onChange={(event) =>
                  lv.setSectionBy(event.target.value as SectionBy)
                }
              >
                {Object.entries(SECTION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Toggle
            label="Show percent read"
            note="On the covers of books you started"
            on={lv.showProgress}
            onChange={lv.setShowProgress}
          />
          <div className="sheet-actions">
            <button className="primary" onClick={() => setOptionsOpen(false)}>
              Done
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
