// Catalog calls to native code: feeds and downloads go through Rust (and
// Kotlin on Android), since book files often lack CORS headers.
import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getOpenSearch } from "foliate-js/opds.js";
import { isAndroid } from "../ui/platform";
import { type Download, type Feed, fillTemplate, parseFeed } from "./feed";
import type { Source } from "./sources";

interface Fetched {
  url: string;
  contentType: string;
  body: string;
}

export async function fetchFeed(url: string): Promise<Feed> {
  const got = await invoke<Fetched>("catalog_fetch", { url });
  return parseFeed(got.body, got.contentType, got.url);
}

/** The feed URL for a search in `source`, whose start page is `root`. */
export async function searchUrl(
  source: Source,
  root: Feed,
  query: string,
): Promise<string> {
  if (source.search) return fillTemplate(source.search, query);
  const search = root.search;
  if (!search) throw new Error(`${source.title} has no search.`);
  if (search.kind === "template") return fillTemplate(search.template, query);
  const got = await invoke<Fetched>("catalog_fetch", { url: search.href });
  const doc = new DOMParser().parseFromString(got.body, "application/xml");
  return getOpenSearch(doc).search(
    new Map([[null, new Map([["searchTerms", query]])]]),
  );
}

/** Android's answer when a folder was added before 0.4.13 with read access
 *  only (CatalogHttp.NO_WRITE). */
const READ_ONLY = "Readmax can only read this folder.";

export function isReadOnlyFolder(message: string): boolean {
  return message.includes(READ_ONLY);
}

/** Opens Android's folder picker at the folder so the user can allow
 *  downloads into it. True when writing is now allowed. */
export function allowWrites(folderId: number): Promise<boolean> {
  return invoke<boolean>("catalog_allow_writes", { folderId });
}

/** Saves a book into a library folder; resolves with its file name. */
export async function downloadBook(
  download: Download,
  book: { title: string; authors: string[] },
  folderId: number,
  onPercent: (percent: number) => void,
): Promise<string> {
  const onProgress = (e: { url: string; percent: number }) => {
    if (e.url === download.href) onPercent(e.percent);
  };
  const stop = isAndroid
    ? await addPluginListener("library", "downloadProgress", onProgress)
    : await listen<{ url: string; percent: number }>("catalog-progress", (e) =>
        onProgress(e.payload),
      );
  try {
    const saved = await invoke<{ name: string }>("catalog_download", {
      args: {
        url: download.href,
        mime: download.type,
        title: book.title,
        author: book.authors[0] ?? null,
        folderId,
      },
    });
    return saved.name;
  } finally {
    if (typeof stop === "function") stop();
    else void stop.unregister();
  }
}
