import { nextRelocate, type FoliateView } from "../reader/engine/foliate";
import { summarize } from "./stats";

export interface TurnSample {
  /** next() called -> foliate-js reports the new position (layout done). */
  layoutMs: number;
  /** next() called -> the next painted frame. What the reader sees. Its
   * resolution is the display's frame interval (16.7 ms at 60 Hz). */
  paintMs: number;
  /** True when the turn crossed into a new spine section (a new chapter file). */
  sectionChanged: boolean;
}

/** A turn that takes longer than this is treated as "no more pages". */
const TURN_TIMEOUT_MS = 5000;

const frame = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve));

/** Resolves after the browser has painted the current frame. */
export async function nextPaint(): Promise<void> {
  await frame();
  await frame();
}

/** Median time between animation frames: about 16.7 ms on a 60 Hz screen. */
export async function measureFrameInterval(frames = 60): Promise<number> {
  const intervals: number[] = [];
  let last = await frame();
  for (let i = 0; i < frames; i++) {
    const now = await frame();
    intervals.push(now - last);
    last = now;
  }
  return summarize(intervals)?.median ?? 0;
}

/**
 * Turns `turns` pages forward and times each one. Stops early at the end of the book.
 *
 * foliate-js's next() resolves about 100 ms after the page shows (it holds a lock
 * against double taps), so timing stops at relocate and at paint, not at next().
 */
export async function measurePageTurns(
  view: FoliateView,
  turns: number,
  onProgress?: (done: number) => void,
): Promise<TurnSample[]> {
  const samples: TurnSample[] = [];
  let section = view.lastLocation?.section?.current;

  for (let i = 0; i < turns; i++) {
    const relocated = nextRelocate(view, TURN_TIMEOUT_MS);
    const start = performance.now();
    const turn = view.next();
    let detail;
    try {
      detail = await relocated;
    } catch {
      break; // End of book: next() no longer moves.
    }
    const layoutMs = performance.now() - start;
    await nextPaint();
    const paintMs = performance.now() - start;
    await turn;

    const current = detail.section?.current;
    samples.push({ layoutMs, paintMs, sectionChanged: current !== section });
    section = current;
    onProgress?.(i + 1);
  }
  return samples;
}
