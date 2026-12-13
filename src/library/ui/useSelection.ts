// The books picked for a group action, and the last one clicked, where a
// Shift-click range starts.
import { useRef, useState } from "react";
import { selectRange, toggle } from "../selection";

const NONE: ReadonlySet<string> = new Set();

export function useSelection() {
  const [picked, setPicked] = useState<ReadonlySet<string>>(NONE);
  const anchor = useRef<string | null>(null);

  /** `range` is the clicked grid's order for a Shift-click, else null. */
  function select(hash: string, range: string[] | null) {
    // Read the anchor now: React may run the updater after it moves.
    const from = anchor.current;
    setPicked((p) =>
      range ? selectRange(p, range, from, hash) : toggle(p, hash),
    );
    anchor.current = hash;
  }

  function selectAll(hashes: string[]) {
    setPicked((p) => new Set([...p, ...hashes]));
  }

  function clear() {
    setPicked(NONE);
    anchor.current = null;
  }

  return { picked, select, selectAll, clear };
}
