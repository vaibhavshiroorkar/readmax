// Dragging books into groups: when a press becomes a drag or a selection,
// and what a drop does. Pure; `ui/useBookDrag.ts` feeds it pointer events.
import { findGroup, parentPath, type GroupNode } from "./groupTree";

/** Held still this long, a book lifts and can be dragged. */
export const HOLD_MS = 500;
/** On a touch screen, a lifted book still for this much longer selects. */
export const SELECT_MS = 500;
/** Movement smaller than this is a still finger. */
export const SLOP_PX = 8;

export type Phase = "pressing" | "lifted" | "dragging" | "done";

export interface Gesture {
  phase: Phase;
  touch: boolean;
  x0: number;
  y0: number;
  /** When the current phase began, in ms. */
  t0: number;
}

export type GestureEvent =
  | { type: "move"; x: number; y: number }
  | { type: "tick"; t: number }
  | { type: "up" }
  | { type: "cancel" };

/** What the page does after a step. `end` lets go and leaves the press to
 *  whatever else wants it: a scroll, a click. */
export type Effect = "none" | "lift" | "drag" | "select" | "drop" | "end";

export function press(x: number, y: number, t: number, touch: boolean) {
  return { phase: "pressing", touch, x0: x, y0: y, t0: t } satisfies Gesture;
}

const moved = (g: Gesture, x: number, y: number) =>
  Math.hypot(x - g.x0, y - g.y0) > SLOP_PX;

export function step(
  g: Gesture,
  e: GestureEvent,
): { g: Gesture; effect: Effect } {
  const to = (phase: Phase, effect: Effect, t0 = g.t0) => ({
    g: { ...g, phase, t0 },
    effect,
  });
  const stay = { g, effect: "none" as Effect };
  if (g.phase === "done") return stay;
  if (e.type === "cancel") return to("done", "end");
  switch (g.phase) {
    case "pressing":
      if (e.type === "move")
        return moved(g, e.x, e.y) ? to("done", "end") : stay;
      if (e.type === "tick")
        return e.t - g.t0 >= HOLD_MS ? to("lifted", "lift", e.t) : stay;
      return to("done", "end");
    case "lifted":
      if (e.type === "move")
        return moved(g, e.x, e.y) ? to("dragging", "drag") : stay;
      if (e.type === "tick")
        return g.touch && e.t - g.t0 >= SELECT_MS ? to("done", "select") : stay;
      // On the PC a lifted book let go is a click; on the phone, a long-press.
      return to("done", g.touch ? "select" : "end");
    case "dragging":
      return e.type === "up" ? to("done", "drop") : stay;
  }
}

/** The drop area of a book: its cover less a fifth on each side, so a near
 *  miss between two books drops nothing. */
export function inMiddle(
  r: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
): boolean {
  const dx = r.width / 5;
  const dy = r.height / 5;
  return (
    x >= r.left + dx &&
    x <= r.left + r.width - dx &&
    y >= r.top + dy &&
    y <= r.top + r.height - dy
  );
}

/** What a drop at (x, y) on a book's cover does: the middle makes a group
 *  with that book. With manual order the rest of the cover moves the book
 *  before or after it, by the nearer half; otherwise it drops nothing. */
export function bookDrop(
  r: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
  manual: boolean,
): "group" | "before" | "after" | null {
  if (inMiddle(r, x, y)) return "group";
  if (!manual) return null;
  return x >= r.left + r.width / 2 ? "after" : "before";
}

const UNTITLED = "Untitled group";

/** "Untitled group", then "Untitled group 2" and on, at the level under
 *  `parent`, by full path. Names are compared ignoring case, as the store
 *  does. */
export function untitledGroup(
  tree: GroupNode[],
  parent: string | null,
): string {
  const siblings =
    parent === null ? tree : (findGroup(tree, parent)?.children ?? []);
  const taken = new Set(siblings.map((g) => g.name.toLowerCase()));
  let name = UNTITLED;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${UNTITLED} ${i}`;
  return parent === null ? name : `${parent}/${name}`;
}

export type Target =
  | { kind: "book"; hash: string }
  | { kind: "group"; path: string }
  | { kind: "up" };

export interface DropPlan {
  hashes: string[];
  /** The group to put the books in, by path; null only takes them out. */
  to: string | null;
  /** True when `to` is a new group, which opens to be renamed. */
  fresh: boolean;
  /** The opened group they leave, or null to keep every group they are in.
   *  Inside a group a drop moves, so the book does not stay in its list. */
  from: GroupNode | null;
}

/** `from` is the opened group the book is dragged in, or null at the top. */
export function dropPlan(
  hash: string,
  from: GroupNode | null,
  target: Target,
  tree: GroupNode[],
): DropPlan | null {
  const plan = (hashes: string[], to: string | null, fresh = false) => ({
    hashes,
    to,
    fresh,
    from,
  });
  switch (target.kind) {
    case "book":
      if (target.hash === hash) return null;
      return plan(
        [hash, target.hash],
        untitledGroup(tree, from?.path ?? null),
        true,
      );
    case "group":
      return plan([hash], target.path);
    case "up":
      return from ? plan([hash], parentPath(from.path)) : null;
  }
}

const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export function dropMessage(
  p: DropPlan,
  title: (hash: string) => string,
): string {
  const [a, b] = p.hashes.map(title);
  if (p.fresh && p.to) return `Made ${last(p.to)} with ${a} and ${b}.`;
  if (p.to) return `${p.from ? "Moved" : "Added"} ${a} to ${last(p.to)}.`;
  return `Took ${a} out of ${p.from?.name ?? ""}.`;
}
