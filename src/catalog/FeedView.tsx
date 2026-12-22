// One page of a catalog: its sections, its books and a "More" button.
import { useState } from "react";
import { Icon } from "../ui/Icon";
import type { BookEntry } from "../library/books";
import { DownloadButton, type Saving } from "./DownloadButton";
import type { Download, Feed, Publication } from "./feed";

export function FeedView({
  feed,
  canSave,
  saving,
  onOpenBook,
  onOpen,
  onSave,
  onMore,
}: {
  feed: Feed;
  canSave: boolean;
  saving: Record<string, Saving>;
  onOpenBook: (book: BookEntry) => void;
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
                      onOpen={onOpenBook}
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
