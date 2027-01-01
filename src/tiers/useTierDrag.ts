// Dragging a book of a tier list to another place, row or Not ranked. Where
// it lands is decided in tierDrag.ts; the pointer and the moving cover are
// the library's (dragSession.ts).
import { useEffect, useRef } from "react";
import { startDragSession, type Spot } from "../library/ui/dragSession";
import { dropBefore, nearest } from "./tierDrag";

interface Options {
  /** `row` null: not ranked. `before`: the book to stand in front of, or null
   *  for the end of the row. */
  onPlace: (hash: string, row: number | null, before: string | null) => void;
  /** A finger held a book still. */
  onHeld: (hash: string) => void;
}

interface TierSpot extends Spot {
  row: number | null;
  before: string | null;
}

/** As much of Not ranked as stays at the foot of a phone's screen during a
 *  drag: its heading and a line of covers. */
const STRIP = 150;
/** tiers.css pins the strip up to this width. */
const PHONE = "(max-width: 760px)";

const hashOf = (source: HTMLElement) => source.dataset.tierBook ?? "";
const notRanked = () => document.querySelector<HTMLElement>(".tier-unranked");
const stripHeight = () => Math.min(STRIP, window.innerHeight * 0.35);

/** Lets all but the strip hang below the screen. The section keeps its place
 *  and size in the page, so nothing moves under the finger. */
function pinStrip() {
  const section = notRanked();
  const rest = section ? section.offsetHeight - stripHeight() : 0;
  section?.style.setProperty("--tier-strip", `${-Math.max(0, rest)}px`);
}

/** The top of the strip while it is pinned. Else the foot of the screen:
 *  scrolled to, Not ranked is a part of the page like the rows. */
function foot(): number {
  const section = notRanked();
  if (!section || !window.matchMedia(PHONE).matches) return window.innerHeight;
  const { top, height } = section.getBoundingClientRect();
  const pinned = window.innerHeight - Math.min(stripHeight(), height);
  return top >= pinned - 1 ? top : window.innerHeight;
}

function hit(source: HTMLElement, x: number, y: number): TierSpot | null {
  const el = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-tier-row]");
  if (!el) return null;
  const books = [...el.querySelectorAll<HTMLElement>("[data-tier-book]")];
  const beside = nearest(
    books.map((b) => b.getBoundingClientRect()),
    x,
    y,
  );
  const before = dropBefore(books.map(hashOf), hashOf(source), beside);
  if (before === undefined) return null;
  const row = el.dataset.tierRow ? Number(el.dataset.tierRow) : null;
  return beside
    ? { el: books[beside.at], after: beside.after, row, before }
    : { el, row, before };
}

/** The place a dropped book is about to take, at the size of a cover. */
function landing(source: HTMLElement, spot: TierSpot | null): DOMRect {
  const cover = source.getBoundingClientRect();
  if (!spot) return cover;
  const beside = spot.after !== undefined;
  const to = beside ? spot.el : (spot.el.querySelector("ul") ?? spot.el);
  const r = to.getBoundingClientRect();
  const left = !beside
    ? r.left
    : (spot.after ? r.right : r.left) - cover.width / 2;
  return new DOMRect(left, r.top, cover.width, cover.height);
}

export function useTierDrag(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(
    () =>
      startDragSession<TierSpot>({
        sources: "[data-tier-book]",
        cover: (source) => source.querySelector(".cover"),
        copyScale: 1,
        hit,
        edges: () => ({ top: 0, bottom: foot() }),
        landing: (source, spot) => ({ box: landing(source, spot) }),
        escapeCancels: true,
        onDragging: (source) => source && pinStrip(),
        onHeld: (source) => latest.current.onHeld(hashOf(source)),
        onDrop: (source, { row, before }) =>
          latest.current.onPlace(hashOf(source), row, before),
      }),
    [],
  );
}
