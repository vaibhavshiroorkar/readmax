// The two parts of the Internet page. The one open last is this device's own
// business, so it does not sync.
import { loadSites } from "./sites";

export type InternetPart = "sites" | "catalogs";

const KEY = "readmax.internet.part";

/** The part open last. At first, Catalogs unless a site is saved: Readmax
 *  ships catalogs but no sites, so Websites would be an empty page. */
export function loadPart(store: Storage = localStorage): InternetPart {
  const saved = store.getItem(KEY);
  if (saved === "sites" || saved === "catalogs") return saved;
  return loadSites(store).length > 0 ? "sites" : "catalogs";
}

export function savePart(store: Storage, part: InternetPart) {
  store.setItem(KEY, part);
}
