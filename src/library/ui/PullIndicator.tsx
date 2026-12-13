// The spinner that follows a pull from the top of the library.
import { Icon } from "../../ui/Icon";
import { PULL_TRIGGER } from "../../ui/pull";
import type { Pull } from "../../ui/usePullToRefresh";

export function PullIndicator({ pull }: { pull: Pull }) {
  if (pull.offset <= 0 && !pull.refreshing) return null;
  return (
    <div
      className={pull.refreshing ? "pull refreshing" : "pull"}
      style={{
        translate: `-50% ${pull.offset}px`,
        opacity: Math.min(1, pull.offset / PULL_TRIGGER),
      }}
      role="status"
      aria-label={
        pull.refreshing
          ? "Checking your folders for new books"
          : "Pull to check your folders"
      }
    >
      <span style={{ rotate: `${pull.offset * 3}deg` }}>
        <Icon name="refresh" size={22} />
      </span>
    </div>
  );
}
