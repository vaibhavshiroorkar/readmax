// Internet, Catalogs: browse and search OPDS feeds, save free books into a
// library folder. The rescan that follows adds them to the library.
import { type ReactNode, useEffect, useState } from "react";
import type { BookEntry } from "../library/books";
import type { Folder } from "../library/library";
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
import { SaveTarget, SearchForm } from "./CatalogControls";
import type { Saving } from "./DownloadButton";
import type { Download, Feed, Publication } from "./feed";
import { FeedView } from "./FeedView";
import { loadSources, type Source } from "./sources";
import { SourceList } from "./SourceList";
import { useSaveFolder } from "./useSaveFolder";
import { onSettingsSynced, touches } from "../sync/signals";

type Page =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; feed: Feed };

export function CatalogsView({
  nav,
  folders,
  onOpen: onOpenBook,
}: {
  /** The switch between the parts of Internet, shown above the list. */
  nav: ReactNode;
  folders: Folder[];
  onOpen: (book: BookEntry) => void;
}) {
  const [sources, setSources] = useState(() => loadSources());
  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "catalog.")) setSources(loadSources());
      }),
    [],
  );
  const [source, setSource] = useState<Source | null>(null);
  /** Feed URLs from the catalog's start page to the one shown. */
  const [trail, setTrail] = useState<string[]>([]);
  const [page, setPage] = useState<Page>({ kind: "loading" });
  const [root, setRoot] = useState<Feed | null>(null);
  const { target } = useSaveFolder(folders);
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

  async function save(pub: Publication, dl: Download) {
    if (!target) return;
    setSaving((s) => ({
      ...s,
      [dl.href]: { kind: "progress", percent: null },
    }));
    try {
      const saved = await downloadBook(dl, pub, target.id, (percent) =>
        setSaving((s) => ({ ...s, [dl.href]: { kind: "progress", percent } })),
      );
      const done: Saving = saved.already
        ? { kind: "already", book: saved.already }
        : { kind: "saved", name: saved.name };
      setSaving((s) => ({ ...s, [dl.href]: done }));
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
        nav={nav}
        target={target}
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
          aria-label={trail.length > 1 ? "Back" : "Back to Catalogs"}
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

      {target === null && <SaveTarget target={target} />}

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
          canSave={!!target}
          saving={saving}
          onOpenBook={onOpenBook}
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
