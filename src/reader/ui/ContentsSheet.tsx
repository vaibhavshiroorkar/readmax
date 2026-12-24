// The Contents sheet: the book's table of contents, and your bookmarks.
import { useState } from "react";
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";
import type { TocItem } from "../engine/foliate";
import type { Locator } from "../engine/locator";
import { rowText, type Mark } from "../marks/marks";
import { TocList } from "./TocList";

const TABS = [
  ["contents", "Contents"],
  ["bookmarks", "Bookmarks"],
] as const;

export function ContentsSheet({
  toc,
  currentHref,
  onSelect,
  bookmarks,
  onSelectPlace,
  onRemoveBookmark,
  onClose,
  leaving,
}: {
  toc: TocItem[];
  currentHref: string | undefined;
  onSelect: (href: string) => void;
  /** In book order. */
  bookmarks: readonly Mark[];
  onSelectPlace: (place: Locator) => void;
  onRemoveBookmark: (mark: Mark) => void;
  onClose: () => void;
  leaving?: boolean;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("contents");
  const tabs = (
    <div className="seg">
      {TABS.map(([name, label]) => (
        <button
          key={name}
          aria-pressed={tab === name}
          onClick={() => setTab(name)}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <Sheet
      title="Contents"
      head={tabs}
      tall
      onClose={onClose}
      leaving={leaving}
    >
      {tab === "contents" ? (
        <TocList toc={toc} currentHref={currentHref} onSelect={onSelect} />
      ) : (
        <BookmarkList
          bookmarks={bookmarks}
          onSelect={onSelectPlace}
          onRemove={onRemoveBookmark}
        />
      )}
    </Sheet>
  );
}

function BookmarkList({
  bookmarks,
  onSelect,
  onRemove,
}: {
  bookmarks: readonly Mark[];
  onSelect: (place: Locator) => void;
  onRemove: (mark: Mark) => void;
}) {
  return (
    <div className="mark-panel">
      {bookmarks.length === 0 && (
        <p className="sheet-empty">
          No bookmarks in this book yet. The bookmark icon at the top right adds
          one.
        </p>
      )}
      <ul className="mark-list">
        {bookmarks.map((mark) => {
          const { title, text, percent } = rowText(mark);
          return (
            <li key={mark.id} className="mark-row">
              <button
                className="mark-go"
                onClick={() => mark.locator && onSelect(mark.locator)}
              >
                <span className="mark-head">
                  <span>{title}</span>
                  <span>{percent}</span>
                </span>
                {text && <span className="mark-text">{text}</span>}
              </button>
              <button
                className="reader-icon-btn"
                aria-label={`Remove bookmark: ${text ?? title}`}
                onClick={() => onRemove(mark)}
              >
                <Icon name="close" size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
