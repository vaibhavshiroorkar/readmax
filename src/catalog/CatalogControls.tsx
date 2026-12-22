// The search box and the "Saves to" folder picker above a catalog page.
import { useState } from "react";
import { displayPath, type Folder } from "../library/library";
import { Icon } from "../ui/Icon";

export function SearchForm({
  onSearch,
}: {
  onSearch: (query: string) => void;
}) {
  const [query, setQuery] = useState("");
  return (
    <form
      className="catalog-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (!query.trim()) return;
        // Closes the phone's keyboard so the results show.
        (document.activeElement as HTMLElement | null)?.blur();
        onSearch(query.trim());
      }}
    >
      <Icon name="search" />
      <input
        type="search"
        placeholder="Search this catalog"
        aria-label="Search this catalog"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </form>
  );
}

/** Where downloads go: the main folder, changed in My files. Undefined
 *  while it loads. */
export function SaveTarget({ target }: { target: Folder | null | undefined }) {
  if (target === undefined) return null;
  if (!target)
    return (
      <p className="catalog-note">
        Add a folder in Settings, Folders before downloading.
      </p>
    );
  return (
    <p className="catalog-target">
      Saves to {displayPath(target.path)}. Change it in My files.
    </p>
  );
}
