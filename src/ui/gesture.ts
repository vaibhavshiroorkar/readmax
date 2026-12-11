/** A drag that ends past a third of the way, or a quick flick, completes;
 *  anything less springs back. Distances in px, velocity in px per ms. */
export function dragCompletes(
  distance: number,
  size: number,
  velocity: number,
): boolean {
  if (distance <= 0) return false;
  if (distance > size / 3) return true;
  return velocity > 0.5 && distance > 24;
}

/** Tracks one pointer along one axis, keeping its latest speed. */
export class DragTracker {
  private start: number;
  private last: number;
  private lastTime: number;
  velocity = 0;

  constructor(position: number, time: number) {
    this.start = this.last = position;
    this.lastTime = time;
  }

  /** Distance from the start, after a move to `position`. */
  move(position: number, time: number): number {
    const dt = time - this.lastTime;
    if (dt > 0) this.velocity = (position - this.last) / dt;
    this.last = position;
    this.lastTime = time;
    return position - this.start;
  }
}
