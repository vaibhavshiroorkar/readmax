import { useEffect, useState } from "react";
import { einkScreen } from "../reader/engine/eink";

/** What to render for a value that can close: while it leaves, the last open
 *  value stays on screen so its exit animation can play. */
export type Presence<T> = { shown: T | null; leaving: boolean };

/** The next presence when the wanted value changes. Opening, or switching to
 *  another value, takes effect at once; closing starts a leave. */
export function nextPresence<T>(
  current: Presence<T>,
  wanted: T | null,
): Presence<T> {
  if (wanted !== null) return { shown: wanted, leaving: false };
  if (current.shown === null) return current;
  return { shown: current.shown, leaving: true };
}

/** Exit animations last this long; CSS uses the same number. */
export const LEAVE_MS = 180;

export function usePresence<T>(wanted: T | null): Presence<T> {
  const [presence, setPresence] = useState<Presence<T>>({
    shown: wanted,
    leaving: false,
  });
  const [last, setLast] = useState(wanted);
  // Derive during render, so an open shows on the same frame.
  if (wanted !== last) {
    setLast(wanted);
    setPresence((p) => nextPresence(p, wanted));
  }
  useEffect(() => {
    if (!presence.leaving) return;
    const t = window.setTimeout(
      () => setPresence({ shown: null, leaving: false }),
      reducedMotion() ? 0 : LEAVE_MS,
    );
    return () => window.clearTimeout(t);
  }, [presence]);
  return presence;
}

export function reducedMotion(): boolean {
  return (
    einkScreen() ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
