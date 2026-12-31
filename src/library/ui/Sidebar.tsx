import type { CSSProperties } from "react";
import type { ScanProgress } from "../library";
import type { View } from "../query";
import { can } from "../../platform/abilities";
import { Icon, type IconName } from "../../ui/Icon";
import { useSwipeClose } from "../../ui/useSwipeClose";
import { placeOnScreen, useSidePlaces } from "./SidePlaces";

interface SidebarProps {
  /** Library problems to fix, shown on Settings. */
  problems: number;
  /** The Favourites row shows once there is one. */
  hasFavourites: boolean;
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
  count = 0,
  onClick,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  count?: number;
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
        {count > 0 && (
          <span className="count" aria-label={`${count} to fix`}>
            {count}
          </span>
        )}
      </button>
    </li>
  );
}

export function Sidebar({
  problems,
  hasFavourites,
  view,
  progress,
  open,
  onClose,
  onView,
  onBench,
}: SidebarProps) {
  const swipe = useSwipeClose(open, onClose);
  const places = useSidePlaces(view, onView);
  const items: { to: View; label: string; icon: IconName }[] = [
    { to: { kind: "all" }, label: "All books", icon: "books" },
    // Stays while its page is on screen, also when the last one is taken out.
    ...(hasFavourites || view.kind === "favourites"
      ? [
          {
            to: { kind: "favourites" },
            label: "Favourites",
            icon: "heart",
          } as const,
        ]
      : []),
    { to: { kind: "tiers" }, label: "Tier lists", icon: "tiers" },
    ...(can.files
      ? [{ to: { kind: "files" }, label: "My files", icon: "file" } as const]
      : []),
    // Last above the divider and the user's places.
    ...(can.websites
      ? [
          {
            to: { kind: "internet" },
            label: "Internet",
            icon: "compass",
          } as const,
        ]
      : []),
  ];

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
                  placeOnScreen(view) === null)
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
              count={problems}
              active={view.kind === "settings" && view.category !== "account"}
              onClick={() => onView({ kind: "settings" })}
            />
            {can.signIn && (
              <Item
                label="Account"
                icon="person"
                active={view.kind === "settings" && view.category === "account"}
                onClick={() =>
                  onView({ kind: "settings", category: "account" })
                }
              />
            )}
          </ul>
        </div>
      </nav>
      {places.sheets}
    </>
  );
}
