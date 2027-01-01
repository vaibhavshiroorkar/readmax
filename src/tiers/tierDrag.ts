// Where a dragged book lands in a row. Pure; useTierDrag.ts feeds it the
// covers on screen.

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Beside the book at `at` in the row. */
export interface Beside {
  at: number;
  after: boolean;
}

/** How far `v` is outside `from` to `from + size`. */
const outside = (v: number, from: number, size: number) =>
  Math.max(from - v, 0, v - from - size);

/** The side of a cover that (x, y) is nearest to, in the nearest line of
 *  covers. Null: the row has none. */
export function nearest(boxes: Box[], x: number, y: number): Beside | null {
  const far = boxes.map((b) => ({
    dy: outside(y, b.top, b.height),
    dx: x - b.left - b.width / 2,
  }));
  let at = -1;
  far.forEach((f, i) => {
    const best = far[at];
    if (
      !best ||
      f.dy < best.dy ||
      (f.dy === best.dy && Math.abs(f.dx) < Math.abs(best.dx))
    )
      at = i;
  });
  return at < 0 ? null : { at, after: far[at].dx >= 0 };
}

/** The book that `hash` must stand in front of to land there. Null: the end.
 *  Undefined: it stands there already, so there is nothing to write. */
export function dropBefore(
  row: string[],
  hash: string,
  beside: Beside | null,
): string | null | undefined {
  const next = (from: number) =>
    row.slice(from).find((h) => h !== hash) ?? null;
  const before = beside ? next(beside.after ? beside.at + 1 : beside.at) : null;
  const now = row.indexOf(hash);
  return now >= 0 && next(now) === before ? undefined : before;
}
