// Shown after a jump to a match: step to the next or previous one, go back
// to where you were, or stay here.
import { Icon } from "../../ui/Icon";
import type { Find } from "./useFind";
import "./find.css";

export function FindBar({ find, raised }: { find: Find; raised: boolean }) {
  const { active, results, backLabel } = find;
  if (active === null) return null;
  const total = `${results.hits.length}${results.more ? "+" : ""}`;
  return (
    <div
      className={raised ? "find-bar raised" : "find-bar"}
      role="toolbar"
      aria-label="Search results"
    >
      <button
        className="find-step find-previous"
        aria-label="Previous match"
        disabled={active === 0}
        onClick={() => find.goTo(active - 1)}
      >
        <Icon name="chevron" size={20} />
      </button>
      <span>
        {active + 1} of {total}
      </span>
      <button
        className="find-step"
        aria-label="Next match"
        disabled={active === results.hits.length - 1}
        onClick={() => find.goTo(active + 1)}
      >
        <Icon name="chevron" size={20} />
      </button>
      {backLabel && (
        <button className="find-back" onClick={find.goBack}>
          Back to {backLabel}
        </button>
      )}
      <button
        className="find-step"
        aria-label="End search and stay here"
        onClick={find.end}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
