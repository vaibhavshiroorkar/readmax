// The list of OPDS catalogs, with the form that adds one.
import { type FormEvent, useState } from "react";
import { PairForm } from "../share/PairForm";
import { isAndroid } from "../ui/platform";
import { Icon } from "../ui/Icon";
import {
  addSource,
  hiddenBuiltIns,
  removeSource,
  restoreBuiltIns,
  type Source,
} from "./sources";

export function SourceList({
  sources,
  onOpen,
  onChange,
}: {
  sources: Source[];
  onOpen: (s: Source) => void;
  onChange: () => void;
}) {
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = (e: FormEvent) => {
    e.preventDefault();
    try {
      addSource(localStorage, link, name);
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
        Free books from OPDS catalogs, including your own Calibre, Kavita or
        Komga server.
      </p>
      <ul className="catalog-list">
        {sources.map((s) => (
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
                removeSource(localStorage, s.id);
                onChange();
              }}
            >
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ul>
      {sources.length === 0 && (
        <p className="catalog-note">No catalogs. Add one below.</p>
      )}
      {hiddenBuiltIns().length > 0 && (
        <button
          className="catalog-restore"
          onClick={() => {
            restoreBuiltIns(localStorage);
            onChange();
          }}
        >
          Show{" "}
          {hiddenBuiltIns()
            .map((s) => s.title)
            .join(" and ")}{" "}
          again
        </button>
      )}
      <form className="catalog-add" onSubmit={add}>
        <h2>Add a catalog</h2>
        <label>
          Feed link
          <input
            type="url"
            inputMode="url"
            placeholder="https://example.org/opds"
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
        <button type="submit">Add catalog</button>
      </form>
      {isAndroid && <PairForm onPaired={onChange} />}
    </div>
  );
}
