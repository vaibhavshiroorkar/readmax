// The position slider in the bottom bar, and the status line under the page.
import { useEffect, useState } from "react";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { fractionOf } from "../engine/locator";
import { formatTimeLeft } from "../engine/timeLeft";
import type { ReaderSettings } from "../settings/settings";

/** Drag to move through the book. The jump happens on release, so dragging
 *  does not load every chapter on the way. */
export function Scrubber({
  view,
  location,
  onJump,
}: {
  view: FoliateView;
  location: RelocateDetail;
  onJump: (move: Promise<unknown>) => void;
}) {
  const fixed = view.isFixedLayout && location.section;
  const max = fixed ? location.section!.total - 1 : 1000;
  const at = fixed
    ? location.section!.current
    : Math.round(fractionOf(location) * 1000);
  const [draft, setDraft] = useState<number | null>(null);
  const value = draft ?? at;
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    onJump(fixed ? view.goTo(draft) : view.goToFraction(draft / 1000));
  };
  return (
    <div className="scrubber">
      <span>
        {fixed ? `${value + 1} / ${max + 1}` : `${Math.round(value / 10)}%`}
      </span>
      <input
        className="slider"
        type="range"
        min={0}
        max={max}
        value={value}
        aria-label="Position in the book"
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  );
}

/** Whether the reader keeps a strip free below the text for the status
 *  line. Pages have a bottom margin it sits in; scrolled text has none and
 *  ran under it. */
export function statusRoom(s: ReaderSettings, fixedLayout: boolean): boolean {
  const shows =
    s.statusChapter || s.statusTimeLeft || s.statusProgress || s.statusClock;
  return s.flow === "scrolled" && !fixedLayout && shows;
}

/** The line under the page while the bars are hidden. Settings pick what
 *  it shows; the empty chapter span keeps the rest pushed to the right. */
export function ProgressText({
  location,
  fixedLayout,
  settings: s,
}: {
  location: RelocateDetail | null;
  fixedLayout: boolean;
  settings: ReaderSettings;
}) {
  const clock = useClock(s.statusClock);
  if (!location) return <span />;
  if (fixedLayout && location.section) {
    const { current, total } = location.section;
    return (
      <>
        <span className="reader-chapter">{clock}</span>
        {s.statusProgress && (
          <span>
            Page {current + 1} of {total}
          </span>
        )}
      </>
    );
  }
  const percent = Math.round(fractionOf(location) * 100);
  const left = s.statusTimeLeft && formatTimeLeft(location.time?.section);
  return (
    <>
      <span className="reader-chapter">
        {s.statusChapter ? (location.tocItem?.label ?? "") : ""}
      </span>
      {clock && <span>{clock}</span>}
      {left && <span className="reader-left">{left} in chapter</span>}
      {s.statusProgress && <span>{percent}%</span>}
    </>
  );
}

/** The time as the system formats it, updated each minute, or null. */
function useClock(on: boolean): string | null {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    setNow(new Date());
    // Wake at the next minute, then every minute.
    let timer = window.setTimeout(
      function tick() {
        setNow(new Date());
        timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
      },
      60_000 - (Date.now() % 60_000),
    );
    return () => window.clearTimeout(timer);
  }, [on]);
  return on
    ? now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : null;
}
