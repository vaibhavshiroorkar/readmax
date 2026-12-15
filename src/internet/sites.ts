// Sites the Internet tab lists. The list starts empty: the user adds any
// site they choose, and Readmax ships none (DECISIONS.md, "online
// catalogs"). Kept per device, like the catalogs.
import { logFailure } from "../util/log";
import { webLink } from "../util/webLink";

export interface Site {
  id: string;
  title: string;
  url: string;
}

const KEY = "readmax.internet.sites.v1";

export function loadSites(store: Storage = localStorage): Site[] {
  const text = store.getItem(KEY);
  if (!text) return [];
  try {
    const saved = JSON.parse(text) as unknown;
    return Array.isArray(saved) ? (saved as Site[]) : [];
  } catch (e) {
    logFailure("INTERNET saved sites unreadable, starting over", e);
    return [];
  }
}

const write = (store: Storage, sites: Site[]) =>
  store.setItem(KEY, JSON.stringify(sites));

export function addSite(store: Storage, link: string, title: string): Site {
  const url = webLink(link, true);
  const sites = loadSites(store);
  if (sites.some((s) => s.url === url.href))
    throw new Error("That site is already in the list.");
  const site: Site = {
    id: `site-${Date.now().toString(36)}-${sites.length}`,
    title: title.trim() || url.host,
    url: url.href,
  };
  write(store, [...sites, site]);
  return site;
}

export function removeSite(store: Storage, id: string) {
  write(
    store,
    loadSites(store).filter((s) => s.id !== id),
  );
}
