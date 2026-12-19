// The messages a snackbar holds. The newest shows; when it goes, the one
// below it shows again. Plain notes go by themselves, errors and sticky
// messages stay until closed.
export type Tone = "info" | "error";

export interface SnackAction {
  label: string;
  run: () => void;
}

export interface SnackInput {
  /** A message with the key of one already held replaces it in place. */
  key?: string;
  text: string;
  tone?: Tone;
  /** Stays until closed. Errors always do. */
  sticky?: boolean;
  action?: SnackAction;
  /** Called when the user closes it, not when it goes by itself. */
  onClose?: () => void;
}

export interface Snack {
  key: string;
  text: string;
  tone: Tone;
  action?: SnackAction;
  onClose?: () => void;
  /** When it goes by itself, or null: it stays until closed. */
  until: number | null;
}

export const SHOWN_MS = 5000;
/** Time to reach the button. */
export const WITH_ACTION_MS = 8000;
const MOST = 4;

export function pushSnack(
  stack: readonly Snack[],
  input: SnackInput & { key: string },
  now: number,
): Snack[] {
  const tone = input.tone ?? "info";
  const sticky = input.sticky ?? tone === "error";
  const snack: Snack = {
    key: input.key,
    text: input.text,
    tone,
    action: input.action,
    onClose: input.onClose,
    until: sticky ? null : now + (input.action ? WITH_ACTION_MS : SHOWN_MS),
  };
  if (stack.some((s) => s.key === snack.key))
    return stack.map((s) => (s.key === snack.key ? snack : s));
  const next = [...stack, snack];
  while (next.length > MOST) {
    const passing = next.findIndex((s) => s.until !== null);
    next.splice(passing >= 0 ? passing : 0, 1);
  }
  return next;
}

export function dropSnack(
  stack: readonly Snack[],
  key: string,
): readonly Snack[] {
  return stack.some((s) => s.key === key)
    ? stack.filter((s) => s.key !== key)
    : stack;
}

export function expireSnacks(
  stack: readonly Snack[],
  now: number,
): readonly Snack[] {
  const left = stack.filter((s) => s.until === null || s.until > now);
  return left.length === stack.length ? stack : left;
}

export function nextExpiry(stack: readonly Snack[]): number | null {
  const ends = stack.flatMap((s) => (s.until === null ? [] : [s.until]));
  return ends.length ? Math.min(...ends) : null;
}

export function topSnack(stack: readonly Snack[]): Snack | null {
  return stack.length ? stack[stack.length - 1] : null;
}
