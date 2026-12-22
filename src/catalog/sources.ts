// The catalogs the Catalogs view lists: two legal built-ins and any feed the
// user adds (DECISIONS.md, "online catalogs"). Sync carries the list to the
// other devices (src/sync/prefs.ts).
import { logFailure } from "../util/log";
import { webLink } from "../util/webLink";
import { settingsChanged } from "../sync/signals";

export interface Source {
  id: string;
  title: string;
  url: string;
  /** A search template, for feeds whose own search link is broken. */
  search?: string;
  builtIn?: boolean;
}

export const BUILT_IN: readonly Source[] = [
  {
    id: "gutenberg",
    title: "Project Gutenberg",
    url: "https://www.gutenberg.org/ebooks.opds/",
    // Its OpenSearch file answers 404 (checked 2026-12-13); this URL works.
    search: "https://www.gutenberg.org/ebooks/search.opds/?query={searchTerms}",
    builtIn: true,
  },
  {
    id: "archive",
    title: "Internet Archive",
    url: "https://archive.org/services/opds",
    builtIn: true,
  },
];

const KEY = "readmax.catalogs.v1";

export interface Saved {
  added: Source[];
  hidden: string[];
}

export function readCatalogs(store: Storage): Saved {
  const text = store.getItem(KEY);
  if (!text) return { added: [], hidden: [] };
  try {
    const saved = JSON.parse(text) as Partial<Saved>;
    return { added: saved.added ?? [], hidden: saved.hidden ?? [] };
  } catch (e) {
    logFailure("CATALOGS saved list unreadable, starting over", e);
    return { added: [], hidden: [] };
  }
}

export const writeCatalogs = (store: Storage, saved: Saved) => {
  store.setItem(KEY, JSON.stringify(saved));
  settingsChanged();
};

export function loadSources(store: Storage = localStorage): Source[] {
  const { added, hidden } = readCatalogs(store);
  return [...BUILT_IN.filter((s) => !hidden.includes(s.id)), ...added];
}

export function addSource(store: Storage, link: string, title: string): Source {
  const url = webLink(link);
  if (loadSources(store).some((s) => s.url === url.href))
    throw new Error("That catalog is already in the list.");
  const saved = readCatalogs(store);
  const source: Source = {
    id: `user-${Date.now().toString(36)}`,
    title: title.trim() || url.host,
    url: url.href,
  };
  writeCatalogs(store, { ...saved, added: [...saved.added, source] });
  return source;
}

/** Renames a catalog the user added; a blank name goes back to its host.
 *  Built-in ones keep theirs: sync carries only whether they are hidden. */
export function renameSource(store: Storage, id: string, title: string) {
  const saved = readCatalogs(store);
  writeCatalogs(store, {
    ...saved,
    added: saved.added.map((s) =>
      s.id === id ? { ...s, title: title.trim() || new URL(s.url).host } : s,
    ),
  });
}

export function removeSource(store: Storage, id: string) {
  const saved = readCatalogs(store);
  if (BUILT_IN.some((s) => s.id === id))
    writeCatalogs(store, {
      ...saved,
      hidden: [...new Set([...saved.hidden, id])],
    });
  else
    writeCatalogs(store, {
      ...saved,
      added: saved.added.filter((s) => s.id !== id),
    });
}

/** Built-in catalogs the user removed, so the list can offer them back. */
export function hiddenBuiltIns(store: Storage = localStorage): Source[] {
  const { hidden } = readCatalogs(store);
  return BUILT_IN.filter((s) => hidden.includes(s.id));
}

export function restoreBuiltIns(store: Storage) {
  writeCatalogs(store, { ...readCatalogs(store), hidden: [] });
}
