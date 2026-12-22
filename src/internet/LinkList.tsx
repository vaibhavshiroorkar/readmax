// The list both parts of Internet start with: saved links, a menu on each
// (Rename, Remove), and a row that opens a sheet to add one.
import { type FormEvent, type ReactNode, useState } from "react";
import { SaveTarget } from "../catalog/CatalogControls";
import type { Folder } from "../library/library";
import { Icon } from "../ui/Icon";
import { usePresence } from "../ui/presence";
import { Sheet } from "../ui/Sheet";

export interface Link {
  id: string;
  title: string;
  url: string;
  /** Its name cannot change, so its menu has no Rename. */
  builtIn?: boolean;
}

type Step<T> =
  { kind: "add" } | { kind: "menu"; link: T } | { kind: "rename"; link: T };

export function LinkList<T extends Link>({
  nav,
  links,
  what,
  linkLabel = "Link",
  placeholder,
  addHint,
  empty,
  target,
  onOpen,
  onAdd,
  onRename,
  onRemove,
  more,
}: {
  /** The switch between Websites and Catalogs. */
  nav: ReactNode;
  links: T[];
  /** "website" or "catalog", for the add row and the sheets. */
  what: string;
  linkLabel?: string;
  placeholder: string;
  addHint?: string;
  empty: string;
  target: Folder | null | undefined;
  onOpen: (link: T) => void;
  /** Throws an Error whose message the form shows. */
  onAdd: (url: string, name: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  /** Rows after the add row, as list items. */
  more?: ReactNode;
}) {
  const [step, setStep] = useState<Step<T> | null>(null);
  const { shown, leaving } = usePresence(step);
  const close = () => setStep(null);

  return (
    <div className="catalog">
      {nav}
      {links.length === 0 && <p className="catalog-note">{empty}</p>}
      <ul className="catalog-list">
        {links.map((link) => {
          const host = new URL(link.url).host;
          return (
            <li key={link.id} className="catalog-source">
              <button className="catalog-row" onClick={() => onOpen(link)}>
                <span className="catalog-row-text">
                  <span className="catalog-row-title">{link.title}</span>
                  {link.title !== host && (
                    <span className="catalog-row-sub">{host}</span>
                  )}
                </span>
              </button>
              <button
                className="catalog-options"
                aria-label={`Options for ${link.title}`}
                title="Options"
                onClick={() => setStep({ kind: "menu", link })}
              >
                <Icon name="more" size={24} />
              </button>
            </li>
          );
        })}
        <AddRow
          label={`Add a ${what}`}
          onClick={() => setStep({ kind: "add" })}
        />
        {more}
      </ul>
      <SaveTarget target={target} />

      {shown?.kind === "add" && (
        <Sheet title={`Add a ${what}`} onClose={close} leaving={leaving}>
          <LinkForm
            action="Add"
            hint={addHint}
            link={{ label: linkLabel, placeholder }}
            onDone={(url, name) => {
              onAdd(url, name);
              close();
            }}
          />
        </Sheet>
      )}
      {shown?.kind === "menu" && (
        <Sheet title={shown.link.title} onClose={close} leaving={leaving}>
          {!shown.link.builtIn && (
            <button
              className="sheet-option"
              onClick={() => setStep({ kind: "rename", link: shown.link })}
            >
              <Icon name="text" size={24} />
              <span>Rename</span>
            </button>
          )}
          <button
            className="sheet-option"
            onClick={() => {
              close();
              onRemove(shown.link.id);
            }}
          >
            <Icon name="close" size={24} />
            <span>Remove</span>
          </button>
        </Sheet>
      )}
      {shown?.kind === "rename" && (
        <Sheet title={`Rename ${what}`} onClose={close} leaving={leaving}>
          <LinkForm
            action="Rename"
            name={shown.link.title}
            onDone={(_url, name) => {
              onRename(shown.link.id, name);
              close();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

/** A row at the end of the list that adds something to it. */
export function AddRow({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button className="catalog-row catalog-add-row" onClick={onClick}>
        <Icon name="plus" />
        <span>{label}</span>
      </button>
    </li>
  );
}

/** A name, and with `link` the address it belongs to. */
function LinkForm({
  action,
  hint,
  link,
  name: initial = "",
  onDone,
}: {
  action: string;
  hint?: string;
  link?: { label: string; placeholder: string };
  name?: string;
  onDone: (url: string, name: string) => void;
}) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    try {
      onDone(url, name);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <form className="catalog-add" onSubmit={submit}>
      {hint && <p className="catalog-note">{hint}</p>}
      {link && (
        <label>
          {link.label}
          <input
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            autoFocus
            placeholder={link.placeholder}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
        </label>
      )}
      <label>
        {link ? "Name (optional)" : "Name"}
        <input
          value={name}
          autoFocus={!link}
          onFocus={(e) => e.target.select()}
          enterKeyHint="done"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {error && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" type="submit">
        {action}
      </button>
    </form>
  );
}
