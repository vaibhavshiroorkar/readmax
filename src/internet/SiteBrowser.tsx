// An open site: Readmax's bar on top, the native web view in the space
// below it (the "hole"). The page measures the hole and tells native code
// where to draw; the web view hides while the side menu covers it.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BookEntry } from "../library/books";
import { Icon } from "../ui/Icon";
import { useBackLayer } from "../ui/useBackLayer";
import { logFailure } from "../util/log";
import {
  boundsOf,
  closeSite,
  type DownloadNote,
  listenToSite,
  openSite,
  type PageNote,
  placeSite,
  reloadSite,
  showSite,
  siteBack,
  siteInBrowser,
} from "./api";
import { downloadText } from "./notes";
import type { Site } from "./sites";

/** The site native code holds, kept while the user visits other screens. */
let loaded: string | null = null;
/** The page that site is on: native code reports it only when it changes. */
let loadedPage: PageNote = {};

export function SiteBrowser({
  site,
  folderId,
  covered,
  onOpen,
  onClose,
}: {
  site: Site;
  folderId: number | null;
  covered: boolean;
  onOpen: (book: BookEntry) => void;
  onClose: () => void;
}) {
  const hole = useRef<HTMLDivElement>(null);
  const folder = useRef(folderId);
  const [page, setPage] = useState<PageNote>(() =>
    loaded === site.id ? loadedPage : { title: site.title },
  );
  const [note, setNote] = useState<DownloadNote | null>(null);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    folder.current = folderId;
  });

  useEffect(() => {
    loadedPage = page;
  }, [page]);

  const fail = (tag: string) => (e: unknown) => setError(logFailure(tag, e));

  useEffect(() => {
    let stop: (() => void) | null = null;
    let live = true;
    listenToSite(
      () => folder.current,
      (n) =>
        setPage((p) => ({ url: n.url ?? p.url, title: n.title ?? p.title })),
      setNote,
    ).then((s) => {
      if (live) stop = s;
      else s();
    }, fail("INTERNET listen"));
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  // Opens the site, or shows it again when returning to the tab; hides it
  // when leaving, so it is still there on return.
  useEffect(() => {
    const el = hole.current;
    if (!el) return;
    // The resize watcher fires at once; until the web view exists there is
    // nothing to place.
    let ready = false;
    const start =
      loaded === site.id
        ? showSite(true).then(() => placeSite(boundsOf(el)))
        : openSite(site.url, folder.current, boundsOf(el)).then(() => {
            loaded = site.id;
          });
    start.then(() => {
      ready = true;
    }, fail("INTERNET open"));
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (ready) placeSite(boundsOf(el)).catch(fail("INTERNET place"));
      });
    };
    const watch = new ResizeObserver(place);
    watch.observe(el);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("resize", place);
      showSite(false).catch(fail("INTERNET hide"));
    };
  }, [site.id, site.url]);

  useEffect(() => {
    if (loaded === site.id) showSite(!covered).catch(fail("INTERNET show"));
  }, [covered, site.id]);

  const close = () => {
    loaded = null;
    closeSite().catch(fail("INTERNET close"));
    onClose();
  };
  const back = () =>
    siteBack().then((went) => {
      if (!went) close();
    }, fail("INTERNET back"));
  useBackLayer(true, () => void back());

  const host = page.url ? safeHost(page.url) : safeHost(site.url);
  return (
    <div className="site-browser">
      <div className="site-bar">
        <button
          className="icon-btn"
          aria-label={`Close ${site.title}`}
          title="Close"
          onClick={close}
        >
          <Icon name="close" size={22} />
        </button>
        <button
          className="icon-btn"
          aria-label="Back"
          title="Back"
          onClick={() => void back()}
        >
          <Icon name="back" size={22} />
        </button>
        <span className="site-where">
          <span className="site-title">{page.title || host}</span>
          {page.title && page.title !== host && (
            <span className="site-host">{host}</span>
          )}
        </span>
        <button
          className="icon-btn"
          aria-label="Reload"
          title="Reload"
          onClick={() => void reloadSite().catch(fail("INTERNET reload"))}
        >
          <Icon name="refresh" size={22} />
        </button>
        <button
          className="icon-btn"
          aria-label="Open in browser"
          title="Open in browser"
          onClick={() => void siteInBrowser().catch(fail("INTERNET browser"))}
        >
          <Icon name="external" size={22} />
        </button>
      </div>
      {(error ?? note) && (
        <p
          className={
            error ||
            note?.state === "failed" ||
            note?.state === "refused" ||
            note?.state === "noFolder"
              ? "site-note site-error"
              : "site-note"
          }
          role="status"
        >
          {error ?? (note && downloadText(note))}
          {!error && note?.state === "already" && (
            <>
              {" "}
              <button onClick={() => onOpen(note.book)}>Open</button>
            </>
          )}
        </p>
      )}
      <div className="site-hole" ref={hole} />
    </div>
  );
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
