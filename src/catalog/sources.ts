// The catalogs the Catalogs view lists: two legal built-ins and any feed the
// user adds (DECISIONS.md, "online catalogs"). Kept per device, like the
// reader settings.
import { logFailure } from "../util/log";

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

interface Saved {
  added: Source[];
  hidden: string[];
}

function read(store: Storage): Saved {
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

const write = (store: Storage, saved: Saved) =>
  store.setItem(KEY, JSON.stringify(saved));

export function loadSources(store: Storage = localStorage): Source[] {
  const { added, hidden } = read(store);
  return [...BUILT_IN.filter((s) => !hidden.includes(s.id)), ...added];
}

export function addSource(store: Storage, link: string, title: string): Source {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    throw new Error("Enter a web link, starting with http:// or https://.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new Error("Enter a web link, starting with http:// or https://.");
  if (loadSources(store).some((s) => s.url === url.href))
    throw new Error("That catalog is already in the list.");
  const saved = read(store);
  const source: Source = {
    id: `user-${Date.now().toString(36)}`,
    title: title.trim() || url.host,
    url: url.href,
  };
  write(store, { ...saved, added: [...saved.added, source] });
  return source;
}

export function removeSource(store: Storage, id: string) {
  const saved = read(store);
  if (BUILT_IN.some((s) => s.id === id))
    write(store, { ...saved, hidden: [...new Set([...saved.hidden, id])] });
  else
    write(store, { ...saved, added: saved.added.filter((s) => s.id !== id) });
}

/** Built-in catalogs the user removed, so the list can offer them back. */
export function hiddenBuiltIns(store: Storage = localStorage): Source[] {
  const { hidden } = read(store);
  return BUILT_IN.filter((s) => hidden.includes(s.id));
}

export function restoreBuiltIns(store: Storage) {
  write(store, { ...read(store), hidden: [] });
}
