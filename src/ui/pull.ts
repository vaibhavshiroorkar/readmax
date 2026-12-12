// The distance math for pull to refresh, apart from the touch handling so
// it can be tested.

/** How far the indicator moves, in px, before a release refreshes. */
export const PULL_TRIGGER = 64;
const PULL_MAX = 120;

/** The indicator follows the finger at half speed, so the pull feels
 *  heavy, and stops at a limit. */
export function pullOffset(fingerDistance: number): number {
  return Math.max(0, Math.min(PULL_MAX, fingerDistance / 2));
}

export function pullReleases(offset: number): boolean {
  return offset >= PULL_TRIGGER;
}
