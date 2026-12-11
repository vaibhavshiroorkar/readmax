// E-ink screens ghost: each partial update leaves a faint trace of the last
// page. Readers clear it with a full refresh, which a WebView cannot ask for,
// so ReadMax flashes the page black for a moment, which the panel redraws in
// full. Motion is off too: an e-ink panel shows a slide as a smear.

/** Refresh choices offered, in page turns. 0: never. */
export const REFRESH_CHOICES = [0, 5, 10, 20] as const;
export type RefreshEvery = (typeof REFRESH_CHOICES)[number];

/** How long the black flash stays up. Long enough for one panel update. */
export const FLASH_MS = 120;

export function refreshDue(turns: number, every: number): boolean {
  return every > 0 && turns > 0 && turns % every === 0;
}

/** Marks the whole app as on an e-ink screen: App.css turns motion off. */
export function setEinkScreen(on: boolean): void {
  document.documentElement.classList.toggle("eink", on);
}

export function einkScreen(): boolean {
  return document.documentElement.classList.contains("eink");
}
