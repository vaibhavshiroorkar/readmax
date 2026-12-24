import type { RelocateReason } from "./foliate";
import type { TapZones } from "../settings/settings";
export type TapZone = "left" | "middle" | "right";

/** Share of the width taken by each side zone. The middle gets the rest. */
const SIDE_ZONE = 0.3;

/** Which zone a tap at `x` falls in, for a reader `width` wide starting at 0. */
export function tapZone(x: number, width: number): TapZone {
  if (width <= 0) return "middle";
  const f = x / width;
  if (f < SIDE_ZONE) return "left";
  if (f > 1 - SIDE_ZONE) return "right";
  return "middle";
}

export type TapAction = "left" | "right" | "next" | "bars";

/** What a tap in `zone` does under the chosen tap layout. Left and right
 *  follow the screen, so a right-to-left book still turns the way it reads. */
export function tapAction(zone: TapZone, zones: TapZones): TapAction {
  if (zone === "middle" || zones === "off") return "bars";
  if (zones === "forward") return "next";
  return zone;
}

/**
 * Maps a click inside a book iframe to the top window's coordinates. foliate-js
 * may scale its iframes (PDF pages, comics), so the frame's on-screen size is
 * compared with its own CSS size.
 */
export function clientXInWindow(event: MouseEvent, frame: Element): number {
  const rect = frame.getBoundingClientRect();
  const cssWidth = (frame as HTMLElement).offsetWidth || rect.width;
  const scale = cssWidth > 0 ? rect.width / cssWidth : 1;
  return rect.left + event.clientX * scale;
}

/** Clicks on links, form controls or with a text selection are not page turns. */
export function isTapForReader(event: MouseEvent): boolean {
  if (event.button !== 0 || event.defaultPrevented) return false;
  const target = event.target as Element | null;
  if (target?.closest?.("a[href], button, input, select, textarea, label"))
    return false;
  const selection = target?.ownerDocument?.getSelection?.();
  return !selection || selection.isCollapsed;
}

export type KeyAction = "left" | "right" | "next" | "prev";

/** Ctrl+D, or Cmd+D on a Mac: bookmark this page. */
export function isBookmarkKey(event: KeyboardEvent): boolean {
  return withCtrl(event) && event.key.toLowerCase() === "d";
}

/** Ctrl+F, or Cmd+F on a Mac: search in this book. */
export function isFindKey(event: KeyboardEvent): boolean {
  return withCtrl(event) && event.key.toLowerCase() === "f";
}

const withCtrl = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;

/** Keyboard paging. Arrow keys follow the screen; the rest follow reading order. */
export function keyAction(event: KeyboardEvent): KeyAction | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  switch (event.key) {
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "PageDown":
      return "next";
    case "PageUp":
      return "prev";
    case " ":
      return event.shiftKey ? "prev" : "next";
    default:
      return null;
  }
}

/** True when a swipe turned the page. foliate relocates with "snap" after
 *  every touch, a tap included, so only a changed position counts. */
export function swipeTurned(
  reason: RelocateReason,
  before: { cfi: string } | null,
  after: { cfi: string },
): boolean {
  return reason === "snap" && before !== null && before.cfi !== after.cfi;
}
