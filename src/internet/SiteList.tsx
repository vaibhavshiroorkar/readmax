// The Internet tab's start: the user's saved sites, the form that adds one,
// and the folder downloads go to.
import { type FormEvent, useState } from "react";
import { SaveTarget } from "../catalog/CatalogControls";
import type { Folder } from "../library/library";
import { Icon } from "../ui/Icon";
import { addSite, removeSite, type Site } from "./sites";

export function SiteList({
  sites,
  folders,
  target,
  onPick,
  onOpen,
  onChange,
}: {
  sites: Site[];
  folders: Folder[];
  target: Folder | null;
  onPick: (folderId: number) => void;
  onOpen: (site: Site) => void;
  onChange: () => void;
}) {
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = (e: FormEvent) => {
    e.preventDefault();
    try {
      addSite(localStorage, link, name);
      setLink("");
      setName("");
      setError(null);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="catalog">
      <p className="catalog-intro">
        Sites you get books from, opened inside Readmax. Books you download go
        into your library.
      </p>
      {sites.length > 0 && (
        <ul className="catalog-list">
          {sites.map((s) => (
            <li key={s.id} className="catalog-source">
              <button className="catalog-row" onClick={() => onOpen(s)}>
                <span className="catalog-row-text">
                  <span className="catalog-row-title">{s.title}</span>
                  <span className="catalog-row-sub">{new URL(s.url).host}</span>
                </span>
                <Icon name="chevron" />
              </button>
              <button
                className="catalog-remove"
                aria-label={`Remove ${s.title}`}
                title="Remove"
                onClick={() => {
                  removeSite(localStorage, s.id);
                  onChange();
                }}
              >
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <SaveTarget folders={folders} target={target} onPick={onPick} />
      <form className="catalog-add" onSubmit={add}>
        <h2>Add a site</h2>
        <label>
          Link
          <input
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="example.org"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            required
          />
        </label>
        <label>
          Name (optional)
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && (
          <p className="catalog-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit">Add site</button>
      </form>
    </div>
  );
}
