// Tells the reader when another device moved their place: on opening, with
// a way back, or while reading, with a way there. A move under 2% of the
// book says nothing (docs/superpowers/specs/2026-12-14-sync-design.md).
import { useEffect, useRef, useState } from "react";
import { getPosition } from "../../library/books";
import { deviceLabel, isLargeJump } from "../../sync/deviceFile";
import { kindOf, onPlacesMoved, SELF_KIND } from "../../sync/sync";
import { Icon } from "../../ui/Icon";
import { logFailure } from "../../util/log";
import type { FoliateView } from "../engine/foliate";
import { toInitTarget, type Locator } from "../engine/locator";
import type { Load, SyncedJump } from "./useBookFile";

type Notice =
  | { kind: "opened"; device: string; from: Locator; to: Locator }
  | { kind: "moved"; device: string; to: Locator };

const percent = (l: Locator) => `${Math.round(l.fraction * 100)}%`;

function label(device: string): string {
  const kind = kindOf(device);
  return kind ? deviceLabel(kind, SELF_KIND) : "another device";
}

export function useSyncNotice(
  hash: string,
  load: Load,
  view: FoliateView | null,
  /** Where the reader is now, as a fraction of the book. */
  here: number | null,
  onJump: (move: Promise<unknown>) => void,
  /** Closing a move made elsewhere keeps this page, so it is saved anew. */
  onStay: () => void,
) {
  const [moved, setMoved] = useState<Notice | null>(null);
  const [closedJump, setClosedJump] = useState<SyncedJump | null>(null);
  const hereRef = useRef(here);
  useEffect(() => {
    hereRef.current = here;
  }, [here]);

  // The jump made while opening shows until closed; a move while reading
  // replaces it.
  const jump = load.kind === "ready" ? load.jump : null;
  const notice: Notice | null =
    moved ?? (jump && jump !== closedJump ? { kind: "opened", ...jump } : null);
  const close = () => {
    setMoved(null);
    setClosedJump(jump);
  };

  useEffect(
    () =>
      onPlacesMoved((hashes) => {
        if (!hashes.includes(hash)) return;
        getPosition(hash).then(
          (p) => {
            const at = hereRef.current;
            if (!p?.device) return;
            if (at !== null && !isLargeJump(at, p.locator.fraction)) return;
            setMoved({ kind: "moved", device: p.device, to: p.locator });
          },
          (e: unknown) => logFailure("SYNC_NOTICE_FAILED", e),
        );
      }),
    [hash],
  );

  const go = (to: Locator) => {
    close();
    if (view) onJump(view.goTo(toInitTarget(to)));
  };

  const element = notice && (
    <div className="reader-sync" role="status">
      <p>
        {notice.kind === "opened"
          ? `Opened where you are on ${label(notice.device)} (${percent(notice.to)}).`
          : `You are at ${percent(notice.to)} on ${label(notice.device)}.`}
      </p>
      <button
        onClick={() => go(notice.kind === "opened" ? notice.from : notice.to)}
      >
        {notice.kind === "opened"
          ? `Back to ${percent(notice.from)}`
          : "Go there"}
      </button>
      <button
        className="reader-sync-close"
        aria-label="Dismiss"
        onClick={() => {
          if (notice.kind === "moved") onStay();
          close();
        }}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );

  return { element, dismiss: () => notice && close() };
}
