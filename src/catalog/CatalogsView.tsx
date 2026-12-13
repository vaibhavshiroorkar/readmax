// Online catalogs: browse and search OPDS feeds, save free books into a
// library folder. The rescan that follows adds them to the library.
import { type FormEvent, useEffect, useState } from "react";
import { displayPath, type Folder } from "../library/library";
import { Icon } from "../ui/Icon";
import { useBackLayer } from "../ui/useBackLayer";
import { logFailure } from "../util/log";
import {
  allowWrites,
  downloadBook,
  fetchFeed,
  isReadOnlyFolder,
  searchUrl,
} from "./api";
import type { Download, Feed, Publication } from "./feed";
import {
  addSource,
  hiddenBuiltIns,
  loadSources,
  removeSource,
  restoreBuiltIns,
  type Source,
} from "./sources";
import "./catalog.css";

type Page =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; feed: Feed };

type Saving =
  | { kind: "progress"; percent: number | null }
  | { kind: "saved"; name: string }
  | { kind: "failed"; message: string; readOnly?: boolean };

const FOLDER_KEY = "readmax.catalogs.folder";

export function CatalogsView({
  folders,
  onAddFolder,
}: {
  folders: Folder[];
  onAddFolder: () => void;
}) {
  const [sources, setSources] = useState(() => loadSources());
  const [source, setSource] = useState<Source | null>(null);
  /** Feed URLs from the catalog's start page to the one shown. */
  const [trail, setTrail] = useState<string[]>([]);
  const [page, setPage] = useState<Page>({ kind: "loading" });
  const [root, setRoot] = useState<Feed | null>(null);
  const [folderId, setFolderId] = useState<number | null>(
    () => Number(localStorage.getItem(FOLDER_KEY)) || null,
  );
  const [saving, setSaving] = useState<Record<string, Saving>>({});
  /** Bumped by "Try again": the same URL loads again. */
  const [attempt, setAttempt] = useState(0);

  const url = trail[trail.length - 1];
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetchFeed(url).then(
      (feed) => {
        if (!live) return;
        setPage({ kind: "ready", feed });
        if (trail.length === 1) setRoot(feed);
      },
      (e: unknown) =>
        live &&
        setPage({ kind: "failed", message: logFailure("CATALOG fetch", e) }),
    );
    return () => {
      live = false;
    };
  }, [url, trail.length, attempt]);

  /** Every move to another page goes through here, so it shows loading. */
  const go = (next: string[]) => {
    setPage({ kind: "loading" });
    setTrail(next);
  };

  const back = () => {
    if (trail.length > 1) go(trail.slice(0, -1));
    else {
      setSource(null);
      setTrail([]);
      setRoot(null);
    }
  };
  useBackLayer(source !== null, back);

  const open = (s: Source) => {
    setSource(s);
    setRoot(null);
    go([s.url]);
  };

  const target =
    folders.find((f) => f.id === folderId) ??
    (folders.length ? folders[0] : null);

  async function save(pub: Publication, dl: Download) {
    if (!target) return;
    setSaving((s) => ({
      ...s,
      [dl.href]: { kind: "progress", percent: null },
    }));
    try {
      const name = await downloadBook(dl, pub, target.id, (percent) =>
        setSaving((s) => ({ ...s, [dl.href]: { kind: "progress", percent } })),
      );
      setSaving((s) => ({ ...s, [dl.href]: { kind: "saved", name } }));
    } catch (e) {
      const message = logFailure("CATALOG download", e);
      const readOnly = isReadOnlyFolder(message);
      setSaving((s) => ({
        ...s,
        [dl.href]: { kind: "failed", message, readOnly },
      }));
    }
  }

  /** Widens a pre-0.4.13 read-only folder grant, then retries the book. */
  async function allowAndSave(pub: Publication, dl: Download) {
    if (!target) return;
    try {
      if (await allowWrites(target.id)) await save(pub, dl);
    } catch (e) {
      const message = logFailure("CATALOG allow writes", e);
      setSaving((s) => ({ ...s, [dl.href]: { kind: "failed", message } }));
    }
  }

  if (!source)
    return (
      <SourceList
        sources={sources}
        onOpen={open}
        onChange={() => setSources(loadSources())}
      />
    );

  return (
    <div className="catalog">
      <div className="catalog-bar">
        <button
          className="icon-btn catalog-back"
          aria-label={trail.length > 1 ? "Back" : "Back to Online library"}
          title="Back"
          onClick={back}
        >
          <Icon name="back" size={24} />
        </button>
        {(source.search || root?.search) && (
          <SearchForm
            key={source.id}
            onSearch={async (query) => {
              if (!root) return;
              try {
                const next = await searchUrl(source, root, query);
                go([source.url, next]);
              } catch (e) {
                setPage({
                  kind: "failed",
                  message: logFailure("CATALOG search", e),
                });
              }
            }}
          />
        )}
      </div>

      <SaveTarget
        folders={folders}
        target={target}
        onPick={(id) => {
          setFolderId(id);
          localStorage.setItem(FOLDER_KEY, String(id));
        }}
        onAddFolder={onAddFolder}
      />

      {page.kind === "loading" && (
        <p className="catalog-note" role="status">
          Loading {source.title}...
        </p>
      )}
      {page.kind === "failed" && (
        <div className="catalog-note" role="alert">
          <p>Could not load this page: {page.message}</p>
          <button
            onClick={() => {
              setPage({ kind: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {page.kind === "ready" && (
        <FeedView
          feed={page.feed}
          canSave={target !== null}
          saving={saving}
          onOpen={(href) => go([...trail, href])}
          onSave={(pub, dl) => {
            const last = saving[dl.href];
            void (last?.kind === "failed" && last.readOnly
              ? allowAndSave(pub, dl)
              : save(pub, dl));
          }}
          onMore={async (next) => {
            try {
              const more = await fetchFeed(next);
              setPage({
                kind: "ready",
                feed: {
                  ...more,
                  title: page.feed.title,
                  navigation: [...page.feed.navigation, ...more.navigation],
                  publications: [
                    ...page.feed.publications,
                    ...more.publications,
                  ],
                  hidden: page.feed.hidden + more.hidden,
                },
              });
            } catch (e) {
              setPage({
                kind: "failed",
                message: logFailure("CATALOG more", e),
              });
            }
          }}
        />
      )}
    </div>
  );
}

function SourceList({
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
    </div>
  );
}

function SearchForm({ onSearch }: { onSearch: (query: string) => void }) {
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

function SaveTarget({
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

function FeedView({
  feed,
  canSave,
  saving,
  onOpen,
  onSave,
  onMore,
}: {
  feed: Feed;
  canSave: boolean;
  saving: Record<string, Saving>;
  onOpen: (href: string) => void;
  onSave: (pub: Publication, dl: Download) => void;
  onMore: (next: string) => Promise<void>;
}) {
  const [loadingMore, setLoadingMore] = useState(false);
  const empty = feed.navigation.length === 0 && feed.publications.length === 0;
  return (
    <>
      <h2 className="catalog-title">{feed.title}</h2>
      {feed.navigation.length > 0 && (
        <ul className="catalog-list">
          {feed.navigation.map((nav) => (
            <li key={nav.href}>
              <button className="catalog-row" onClick={() => onOpen(nav.href)}>
                <span className="catalog-row-text">
                  <span className="catalog-row-title">{nav.title}</span>
                  {nav.summary && (
                    <span className="catalog-row-sub">{nav.summary}</span>
                  )}
                </span>
                <Icon name="chevron" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {feed.publications.length > 0 && (
        <ul className="catalog-books">
          {feed.publications.map((pub, i) => (
            <li key={`${pub.downloads[0].href}-${i}`} className="catalog-book">
              {pub.cover ? (
                <img
                  className="catalog-cover"
                  src={pub.cover}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <div
                  className="catalog-cover catalog-cover-empty"
                  aria-hidden="true"
                />
              )}
              <div className="catalog-book-text">
                <h3>{pub.title}</h3>
                {pub.authors.length > 0 && (
                  <p className="catalog-authors">{pub.authors.join(", ")}</p>
                )}
                {pub.summary && (
                  <p className="catalog-summary">{pub.summary}</p>
                )}
                <div className="catalog-downloads">
                  {pub.downloads.map((dl) => (
                    <DownloadButton
                      key={dl.href}
                      download={dl}
                      state={saving[dl.href]}
                      disabled={!canSave}
                      onSave={() => onSave(pub, dl)}
                    />
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {empty && <p className="catalog-note">Nothing here.</p>}
      {feed.hidden > 0 && (
        <p className="catalog-note">
          {feed.hidden === 1
            ? "1 book here is"
            : `${feed.hidden} books here are`}{" "}
          hidden: loans, purchases, or formats Readmax does not open.
        </p>
      )}
      {feed.next && (
        <button
          className="catalog-more"
          disabled={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            await onMore(feed.next!);
            setLoadingMore(false);
          }}
        >
          {loadingMore ? "Loading..." : "More"}
        </button>
      )}
    </>
  );
}

function DownloadButton({
  download,
  state,
  disabled,
  onSave,
}: {
  download: Download;
  state: Saving | undefined;
  disabled: boolean;
  onSave: () => void;
}) {
  if (state?.kind === "progress")
    return (
      <span className="catalog-status" role="status">
        Saving {download.label}
        {state.percent !== null ? `: ${state.percent}%` : "..."}
      </span>
    );
  if (state?.kind === "saved")
    return (
      <span className="catalog-status catalog-saved" role="status">
        Saved as {state.name}
      </span>
    );
  return (
    <>
      <button disabled={disabled} onClick={onSave}>
        {state?.kind !== "failed"
          ? download.label
          : state.readOnly
            ? "Allow downloads"
            : `Retry ${download.label}`}
      </button>
      {state?.kind === "failed" && (
        <span className="catalog-error" role="alert">
          {state.message}
        </span>
      )}
    </>
  );
}
