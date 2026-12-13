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

export function SaveTarget({
  folders,
  target,
  onPick,
  onAddFolder,
}: {
  folders: Folder[];
  target: Folder | null;
  onPick: (id: number) => void;
  onAddFolder: () => void;
}) {
  if (!target)
    return (
      <div className="catalog-note">
        <p>Add a library folder first: downloaded books are saved there.</p>
        <button onClick={onAddFolder}>Add folder</button>
      </div>
    );
  if (folders.length === 1)
    return (
      <p className="catalog-target">Saves to {displayPath(target.path)}</p>
    );
  return (
    <label className="catalog-target">
      Saves to
      <select
        value={target.id}
        onChange={(e) => onPick(Number(e.target.value))}
      >
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {displayPath(f.path)}
          </option>
        ))}
      </select>
    </label>
  );
}
