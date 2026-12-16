import type { CSSProperties } from "react";
import type { BookEntry } from "../books";
import type { GroupNode } from "../groupTree";
import type { ScanProgress } from "../library";
import { inView, type View } from "../query";
import { Icon, type IconName } from "../../ui/Icon";
import { useSwipeClose } from "../../ui/useSwipeClose";
import { useSidePlaces } from "./SidePlaces";

interface SidebarProps {
  books: BookEntry[];
  /** The user's groups, for their places below Internet. */
  tree: GroupNode[];
  view: View;
  progress: ScanProgress | null;
  open: boolean;
  onClose: () => void;
  onView: (view: View) => void;
  onBench?: () => void;
}

function Item({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        className="side-item"
        aria-current={active ? "page" : undefined}
        onClick={onClick}
      >
        <Icon name={icon} />
        <span className="side-label">{label}</span>
      </button>
    </li>
  );
}

export function Sidebar({
  books,
  tree,
  view,
  progress,
  open,
  onClose,
  onView,
  onBench,
}: SidebarProps) {
  const swipe = useSwipeClose(open, onClose);
  const places = useSidePlaces(tree, view, onView);
  const items: { to: View; label: string; icon: IconName }[] = [
    { to: { kind: "all" }, label: "All books", icon: "books" },
    { to: { kind: "files" }, label: "My files", icon: "file" },
  ];
  // File problems sit with My files, so Internet stays last above the
  // divider and the user's places.
  if (books.some((book) => inView(book, { kind: "missing" })))
    items.push({
      to: { kind: "missing" },
      label: "Missing files",
      icon: "missing",
    });
  if (books.some((book) => inView(book, { kind: "duplicates" })))
    items.push({
      to: { kind: "duplicates" },
      label: "Duplicates",
      icon: "duplicates",
    });
  items.push(
    { to: { kind: "catalogs" }, label: "Online library", icon: "globe" },
    { to: { kind: "internet" }, label: "Internet", icon: "compass" },
  );

  return (
    <>
      <div
        className={open ? "side-scrim open" : "side-scrim"}
        onClick={onClose}
      />
      <nav
        className={["side", open && "open", swipe.offset > 0 && "dragging"]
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
          {items.map(({ to, label, icon }) => (
            <Item
              key={to.kind}
              label={label}
              icon={icon}
              active={
                view.kind === to.kind ||
                (view.kind === "group" &&
                  to.kind === "all" &&
                  !placeShown(places.paths, view.path))
              }
              onClick={() => onView(to)}
            />
          ))}
        </ul>
        <hr className="side-divider" />
        <ul className="side-list side-places">{places.rows}</ul>
        <div className="side-foot">
          {progress && (
            <p className="side-status" role="status">
              Scanning: {progress.done} of {progress.total}
            </p>
          )}
          {onBench && (
            <button className="side-item side-dev" onClick={onBench}>
              <Icon name="gauge" />
              <span className="side-label">Benchmarks (dev)</span>
            </button>
          )}
          <ul className="side-list">
            <Item
              label="Settings"
              icon="settings"
              active={view.kind === "settings" && view.category !== "account"}
              onClick={() => onView({ kind: "settings" })}
            />
            <Item
              label="Account"
              icon="person"
              active={view.kind === "settings" && view.category === "account"}
              onClick={() => onView({ kind: "settings", category: "account" })}
            />
          </ul>
        </div>
      </nav>
      {places.sheets}
    </>
  );
}

const placeShown = (paths: string[], path: string) => paths.includes(path);
