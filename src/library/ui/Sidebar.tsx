import type { CSSProperties } from "react";
import type { BookEntry } from "../books";
import type { GroupNode } from "../groupTree";
import type { ScanProgress } from "../library";
import { allTags, inView, type View } from "../query";
import { Icon, type IconName } from "../../ui/Icon";
import { useSwipeClose } from "../../ui/useSwipeClose";
import { GroupTree } from "./GroupTree";

interface SidebarProps {
  books: BookEntry[];
  tree: GroupNode[];
  folderCount: number;
  view: View;
  progress: ScanProgress | null;
  version: string | null;
  /** Narrow screens: the sidebar is a drawer, shown while open. */
  open: boolean;
  onClose: () => void;
  onView: (v: View) => void;
  onOpenGroup: (path: string) => void;
  onCreateGroup: (name: string) => void;
  onBench?: () => void;
}

function same(a: View, b: View): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function Item({
  to,
  label,
  icon,
  n,
  view,
  onView,
}: {
  to: View;
  label: string;
  icon: IconName;
  n?: number;
  view: View;
  onView: (v: View) => void;
}) {
  const current =
    same(view, to) ||
    (to.kind === "series" && view.kind === "group" && view.from === "series") ||
    (to.kind === "settings" && view.kind === "settings");
  return (
    <li>
      <button
        className="side-item"
        aria-current={current ? "page" : undefined}
        onClick={() => onView(to)}
      >
        <Icon name={icon} />
        <span className="side-label">{label}</span>
        {n !== undefined && n > 0 && <span className="side-count">{n}</span>}
      </button>
    </li>
  );
}

export function Sidebar(props: SidebarProps) {
  const { books, view, onView } = props;
  const swipe = useSwipeClose(props.open, props.onClose);
  const count = (v: View) => books.filter((b) => inView(b, v)).length;

  const tags = allTags(books);
  const duplicates = count({ kind: "duplicates" });
  const missing = count({ kind: "missing" });

  return (
    <>
      {/* Always mounted, so it fades out as well as in. */}
      <div
        className={props.open ? "side-scrim open" : "side-scrim"}
        onClick={props.onClose}
      />
      <nav
        className={[
          "side",
          props.open && "open",
          swipe.offset > 0 && "dragging",
        ]
          .filter(Boolean)
          .join(" ")}
        style={
          swipe.offset
            ? ({ "--drag": `${-swipe.offset}px` } as CSSProperties)
            : undefined
        }
        aria-label="Library"
        {...swipe.handlers}
      >
        <p className="side-brand">Readmax</p>
        <ul className="side-list">
          <Item
            view={view}
            onView={onView}
            to={{ kind: "all" }}
            label="All books"
            icon="books"
            n={books.length}
          />
          <Item
            view={view}
            onView={onView}
            to={{ kind: "reading" }}
            label="Continue reading"
            icon="reading"
            n={count({ kind: "reading" })}
          />
          <Item
            view={view}
            onView={onView}
            to={{ kind: "series" }}
            label="Series"
            icon="series"
          />
        </ul>

        <GroupTree
          tree={props.tree}
          books={books}
          view={view}
          onOpen={props.onOpenGroup}
          onCreate={props.onCreateGroup}
        />

        {tags.length > 0 && (
          <>
            <h2 className="side-head">Tags</h2>
            <ul className="side-list">
              {tags.map((t) => (
                <Item
                  view={view}
                  onView={onView}
                  key={t}
                  to={{ kind: "tag", tag: t }}
                  label={t}
                  icon="tag"
                  n={count({ kind: "tag", tag: t })}
                />
              ))}
            </ul>
          </>
        )}

        {(duplicates > 0 || missing > 0) && (
          <>
            <h2 className="side-head">Needs a look</h2>
            <ul className="side-list">
              {missing > 0 && (
                <Item
                  view={view}
                  onView={onView}
                  to={{ kind: "missing" }}
                  label="Missing files"
                  icon="missing"
                  n={missing}
                />
              )}
              {duplicates > 0 && (
                <Item
                  view={view}
                  onView={onView}
                  to={{ kind: "duplicates" }}
                  label="Duplicates"
                  icon="duplicates"
                  n={duplicates}
                />
              )}
            </ul>
          </>
        )}

        <div className="side-foot">
          <ul className="side-list">
            <Item
              view={view}
              onView={onView}
              to={{ kind: "catalogs" }}
              label="Catalogs"
              icon="globe"
            />
            <Item
              view={view}
              onView={onView}
              to={{ kind: "folders" }}
              label="Folders and rules"
              icon="folder"
              n={props.folderCount}
            />
            <Item
              view={view}
              onView={onView}
              to={{ kind: "settings" }}
              label="Settings"
              icon="settings"
            />
          </ul>
          {props.progress && (
            <p className="side-status" role="status">
              Scanning: {props.progress.done} of {props.progress.total}
            </p>
          )}
          {props.onBench && (
            <button className="side-item side-dev" onClick={props.onBench}>
              <Icon name="gauge" />
              <span className="side-label">Benchmarks (dev)</span>
            </button>
          )}
          {props.version && (
            <p className="side-version">Version {props.version}</p>
          )}
        </div>
      </nav>
    </>
  );
}
