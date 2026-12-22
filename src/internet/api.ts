// The Internet tab's calls to native code. The site shows in a web view
// that Rust (Windows) or Kotlin (Android) lays over the page, in the space
// the page leaves for it under its bar.
import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Saved } from "../catalog/api";
import type { BookEntry } from "../library/books";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where `el` sits in the window, in CSS pixels. */
export function boundsOf(el: Element): Bounds {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

export interface PageNote {
  url?: string;
  title?: string;
}

export type DownloadNote =
  | { state: "saving"; name: string; percent?: number }
  | { state: "saved"; name: string }
  /** The library has it, so the download was not kept. */
  | { state: "already"; name: string; book: BookEntry }
  | { state: "failed"; name: string; message?: string }
  | { state: "refused"; name: string; message?: string }
  | { state: "noFolder"; name: string };

export const openSite = (url: string, folderId: number | null, b: Bounds) =>
  invoke<void>("internet_open", { url, folderId, bounds: b });
export const placeSite = (b: Bounds) =>
  invoke<void>("internet_bounds", { bounds: b });
export const showSite = (visible: boolean) =>
  invoke<void>("internet_visible", { visible });
/** False when the site was on its first page (Android only). */
export const siteBack = () => invoke<boolean>("internet_back");
export const reloadSite = () => invoke<void>("internet_reload");
export const closeSite = () => invoke<void>("internet_close");
export const siteInBrowser = () => invoke<void>("internet_in_browser");

interface SiteDownload {
  url: string;
  userAgent: string;
  disposition?: string;
  mime?: string;
}

/** Android: the WebView only reports a download; Rust names and saves it. */
async function saveOnAndroid(
  d: SiteDownload,
  folderId: number | null,
  onDownload: (note: DownloadNote) => void,
) {
  if (folderId === null) {
    onDownload({ state: "noFolder", name: "" });
    return;
  }
  onDownload({ state: "saving", name: "" });
  try {
    const saved = await invoke<Saved>("internet_download", {
      args: { ...d, folderId },
    });
    const { name, already } = saved;
    onDownload(
      already
        ? { state: "already", name, book: already }
        : { state: "saved", name },
    );
  } catch (e) {
    const message = logFailure("INTERNET download", e);
    const notBook = message.includes("is not a book");
    onDownload({ state: notBook ? "refused" : "failed", name: "", message });
  }
}

type Stop = () => void;

/** Listens for the site's page changes and downloads; resolves to stop. */
export async function listenToSite(
  folderId: () => number | null,
  onPage: (note: PageNote) => void,
  onDownload: (note: DownloadNote) => void,
): Promise<Stop> {
  if (!isAndroid) {
    const stops = await Promise.all([
      listen<PageNote>("internet-page", (e) => onPage(e.payload)),
      listen<DownloadNote>("internet-download", (e) => onDownload(e.payload)),
    ]);
    return () => stops.forEach((stop) => stop());
  }
  const listeners = await Promise.all([
    addPluginListener("library", "sitePage", onPage),
    addPluginListener("library", "siteDownload", (d: SiteDownload) => {
      void saveOnAndroid(d, folderId(), onDownload);
    }),
    addPluginListener(
      "library",
      "downloadProgress",
      (p: { url: string; percent: number }) =>
        onDownload({ state: "saving", name: "", percent: p.percent }),
    ),
  ]);
  return () =>
    listeners.forEach(
      (l) =>
        void l
          .unregister()
          .catch((e: unknown) => logFailure("INTERNET unlisten", e)),
    );
}
