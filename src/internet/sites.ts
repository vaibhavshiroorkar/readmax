// Sites the Internet tab lists. The list starts empty: the user adds any
// site they choose, and Readmax ships none (DECISIONS.md, "online
// catalogs"). Sync carries the list to the other devices (src/sync/prefs.ts).
import { logFailure } from "../util/log";
import { webLink } from "../util/webLink";
import { settingsChanged } from "../sync/signals";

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

export const saveSites = (store: Storage, sites: Site[]) => {
  store.setItem(KEY, JSON.stringify(sites));
  settingsChanged();
};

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
  saveSites(store, [...sites, site]);
  return site;
}

/** A blank name goes back to the site's host. */
export function renameSite(store: Storage, id: string, title: string) {
  saveSites(
    store,
    loadSites(store).map((s) =>
      s.id === id ? { ...s, title: title.trim() || new URL(s.url).host } : s,
    ),
  );
}

export function removeSite(store: Storage, id: string) {
  saveSites(
    store,
    loadSites(store).filter((s) => s.id !== id),
  );
}
