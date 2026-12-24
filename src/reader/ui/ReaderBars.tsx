// The top bar (back, title, chapter) and the bottom bar (position slider,
// tool buttons). They stay mounted, so they slide out as well as in.
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { Icon, type IconName } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { Scrubber } from "./ReaderStatus";

export type Panel =
  | "toc"
  | "text"
  | "theme"
  | "layout"
  | "define"
  | "find"
  | { footnote: string; href: string }
  | { google: string }
  | null;

export function ReaderBars({
  shown,
  title,
  view,
  location,
  panel,
  onPanel,
  onExit,
  onJump,
  onFind,
  bookmarked,
  onBookmark,
}: {
  shown: boolean;
  title: string;
  view: FoliateView | null;
  location: RelocateDetail | null;
  panel: Panel;
  onPanel: (panel: Panel) => void;
  onExit: () => void;
  onJump: (move: Promise<unknown>) => void;
  /** Opens the search; null for a comic, which has no text. */
  onFind: (() => void) | null;
  /** This page has a bookmark. */
  bookmarked: boolean;
  onBookmark: () => void;
}) {
  const fixed = !!view?.isFixedLayout;
  const tools: [Extract<Panel, string>, IconName, string][] = fixed
    ? [
        ["toc", "toc", "Contents"],
        ["theme", "theme", "Theme"],
        ["layout", "fit", "Page fit"],
      ]
    : [
        ["toc", "toc", "Contents"],
        ["text", "text", "Text"],
        ["theme", "theme", "Theme"],
        ["layout", "layout", "Layout"],
      ];
  return (
    <>
      <header
        className={
          shown
            ? "reader-bar reader-bar-top"
            : "reader-bar reader-bar-top hidden"
        }
        inert={!shown}
      >
        <button
          className="reader-icon-btn"
          aria-label="Back to library"
          onClick={onExit}
        >
          <Icon name="back" size={24} />
        </button>
        <div className="reader-title">
          <h1 title={title}>{title}</h1>
          {location?.tocItem?.label && <p>{location.tocItem.label.trim()}</p>}
        </div>
        {onFind && (
          <button
            className="reader-icon-btn"
            aria-label="Search in this book"
            title={isAndroid ? undefined : "Search in this book (Ctrl+F)"}
            disabled={!location}
            onClick={onFind}
          >
            <Icon name="search" size={24} />
          </button>
        )}
        <button
          className="reader-icon-btn reader-mark-btn"
          aria-label="Bookmark this page"
          aria-pressed={bookmarked}
          title={isAndroid ? undefined : "Bookmark this page (Ctrl+D)"}
          disabled={!location}
          onClick={onBookmark}
        >
          <Icon name="bookmark" size={24} />
        </button>
      </header>
      <footer
        className={
          shown
            ? "reader-bar reader-bar-bottom"
            : "reader-bar reader-bar-bottom hidden"
        }
        inert={!shown}
      >
        {view && location && (
          <Scrubber view={view} location={location} onJump={onJump} />
        )}
        <nav className="reader-tools" aria-label="Reader tools">
          {tools.map(([name, icon, label]) => (
            <button
              key={name}
              className="reader-tool"
              aria-pressed={panel === name}
              onClick={() => onPanel(name)}
            >
              <Icon name={icon} size={24} />
              {label}
            </button>
          ))}
        </nav>
      </footer>
    </>
  );
}
