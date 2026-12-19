// One message at a time at the bottom of the screen. It floats over the
// page, so showing it never moves anything.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Icon } from "./Icon";
import {
  dropSnack,
  expireSnacks,
  nextExpiry,
  pushSnack,
  topSnack,
  type Snack,
  type SnackInput,
} from "./snackStack";
import "./snackbar.css";

export interface Snackbar {
  /** Shows a message and returns its key. */
  show: (input: SnackInput) => string;
  dismiss: (key: string) => void;
  /** The message on top, to render once per screen. */
  element: ReactNode;
}

export function useSnackbar(): Snackbar {
  const [stack, setStack] = useState<readonly Snack[]>([]);
  const count = useRef(0);

  const show = useCallback((input: SnackInput) => {
    count.current += 1;
    const key = input.key ?? `snack-${count.current}`;
    setStack((s) => pushSnack(s, { ...input, key }, Date.now()));
    return key;
  }, []);
  const dismiss = useCallback(
    (key: string) => setStack((s) => dropSnack(s, key)),
    [],
  );

  useEffect(() => {
    const at = nextExpiry(stack);
    if (at === null) return;
    const t = setTimeout(
      () => setStack((s) => expireSnacks(s, Date.now())),
      Math.max(0, at - Date.now()),
    );
    return () => clearTimeout(t);
  }, [stack]);

  const top = topSnack(stack);
  const element = top && (
    <SnackView
      key={top.key}
      snack={top}
      onAction={() => {
        dismiss(top.key);
        top.action?.run();
      }}
      onClose={() => {
        dismiss(top.key);
        top.onClose?.();
      }}
    />
  );
  return { show, dismiss, element };
}

/** Keeps a message in step with a state: shown while `input` is set, gone
 *  when it is null. Closed by the user, it stays closed until the message
 *  changes. Callbacks are read fresh, so callers need not memoize them. */
export function useSnackFor(
  bar: Pick<Snackbar, "show" | "dismiss">,
  key: string,
  input: SnackInput | null,
) {
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const { show, dismiss } = bar;
  // What the message says, so a re-render with the same words shows nothing new.
  const said = input
    ? JSON.stringify([
        input.text,
        input.tone,
        input.sticky,
        input.action?.label,
      ])
    : null;
  const hasClose = !!input?.onClose;
  useEffect(() => {
    const now = latest.current;
    if (said === null || !now) {
      dismiss(key);
      return;
    }
    show({
      ...now,
      key,
      action: now.action && {
        label: now.action.label,
        run: () => latest.current?.action?.run(),
      },
      onClose: hasClose ? () => latest.current?.onClose?.() : undefined,
    });
  }, [said, hasClose, key, show, dismiss]);
  useEffect(() => () => dismiss(key), [key, dismiss]);
}

function SnackView({
  snack,
  onAction,
  onClose,
}: {
  snack: Snack;
  onAction: () => void;
  onClose: () => void;
}) {
  const error = snack.tone === "error";
  return (
    <div
      className={error ? "snackbar snackbar-error" : "snackbar"}
      role={error ? "alert" : "status"}
    >
      <p className="snackbar-text">{snack.text}</p>
      {snack.action && (
        <button className="snackbar-action" onClick={onAction}>
          {snack.action.label}
        </button>
      )}
      <button
        className="snackbar-close"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={onClose}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
