/** Reading time left, from foliate's estimate in minutes (about 1,600
 *  characters a minute). Rounded up, so the last page never says zero. */
export function formatTimeLeft(minutes: number | undefined): string | null {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes < 0)
    return null;
  const whole = Math.max(1, Math.ceil(minutes));
  if (whole < 60) return `${whole} min left`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest ? `${hours} h ${rest} min left` : `${hours} h left`;
}
