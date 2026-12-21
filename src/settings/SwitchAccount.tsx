// Account: move the library to another Google account
// (docs/superpowers/specs/2026-12-22-switch-account-design.md). One card
// walks through it: finish syncing here, pick the account, ask before
// joining a library already there, then sync into the new account.
import { useRef, useState } from "react";
import {
  accessToken,
  beginSwitch,
  cancelSignIn,
  cancelSwitch,
  commitSwitch,
  whoAmI,
} from "../account/google";
import * as drive from "../sync/drive";
import {
  bookSyncNow,
  bookSyncStatus,
  setBookSyncOn,
} from "../sync/books/bookSync";
import { accountSwitched, deviceId, syncNow } from "../sync/sync";
import { switchAccount, type SwitchResult } from "../sync/switchAccount";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { Section } from "./Section";

type Step =
  | { kind: "closed"; note?: string }
  | { kind: "intro" }
  | { kind: "finishing" }
  | { kind: "waiting"; books: number }
  | { kind: "picking" }
  | { kind: "merge"; email: string; devices: number }
  | { kind: "failed"; message: string };

/** Books another device synced that are not here yet, and could be. */
export function booksStillAway(s: {
  waitingForWifi: number;
  waitingForSpace: number;
}): number {
  return s.waitingForWifi + s.waitingForSpace;
}

export function mergeQuestion(email: string, devices: number): string {
  const from = devices === 1 ? "1 device" : `${devices} devices`;
  return `${email} already has a Readmax library from ${from}. Merge your library into it? Books are matched, so none is copied twice.`;
}

/** What the card says once the flow ends without an error. */
export function resultNote(r: SwitchResult): string | undefined {
  switch (r.kind) {
    case "switched":
      return `Moving your library to ${r.to}. The Sync line shows how far it is.`;
    case "same":
      return "That is the account you already use.";
    case "signedOut":
      return "Sign in first.";
    case "cancelled":
      return undefined;
  }
}

export function SwitchAccount({
  current,
  movedTo,
  onSwitched,
}: {
  /** The account in use, by email. */
  current: string | null;
  /** Another device moved the library to this address. */
  movedTo: string | null;
  onSwitched(email: string): void;
}) {
  const [step, setStep] = useState<Step>({ kind: "closed" });
  const answer = useRef<((merge: boolean) => void) | null>(null);

  async function finishHere() {
    setStep({ kind: "finishing" });
    try {
      await syncNow();
      await bookSyncNow();
      const away = booksStillAway(bookSyncStatus());
      if (away > 0) setStep({ kind: "waiting", books: away });
      else await move();
    } catch (e) {
      setStep({ kind: "failed", message: logFailure("SWITCH sync", e) });
    }
  }

  async function move() {
    setStep({ kind: "picking" });
    try {
      const result = await switchAccount({
        store: drive,
        device: deviceId(),
        storage: localStorage,
        now: Date.now,
        oldToken: () => accessToken(),
        whoAmI,
        begin: beginSwitch,
        async commit() {
          const revoked = await commitSwitch();
          if (!revoked)
            console.warn("SWITCH Google did not confirm the old token's end");
        },
        cancel: cancelSwitch,
        confirmMerge: (email, devices) =>
          new Promise<boolean>((resolve) => {
            answer.current = resolve;
            setStep({ kind: "merge", email, devices });
          }),
      });
      if (result.kind === "switched") {
        // Books come along as at first sign-in: the new Drive gets them.
        setBookSyncOn(true);
        accountSwitched();
        onSwitched(result.to);
      }
      setStep({ kind: "closed", note: resultNote(result) });
    } catch (e) {
      setStep({ kind: "failed", message: logFailure("SWITCH failed", e) });
    }
  }

  function decide(merge: boolean) {
    answer.current?.(merge);
    answer.current = null;
    setStep({ kind: "picking" });
  }

  if (step.kind === "closed")
    return (
      <>
        {movedTo && (
          <Section title="Library moved">
            <div className="settings-item">
              <small>
                Your library moved to {movedTo}. This device still syncs with{" "}
                {current ?? "the old account"}.
              </small>
              <button
                className="settings-primary"
                onClick={() => setStep({ kind: "intro" })}
              >
                Switch this device too
              </button>
            </div>
          </Section>
        )}
        {step.note && (
          <p className="settings-note settings-after" role="status">
            {step.note}
          </p>
        )}
        {!movedTo && (
          <button
            className="settings-link settings-after"
            onClick={() => setStep({ kind: "intro" })}
          >
            Switch account
          </button>
        )}
      </>
    );

  return (
    <Section title="Switch account">
      <div className="settings-item">{body()}</div>
    </Section>
  );

  function close() {
    setStep({ kind: "closed" });
  }

  function body() {
    switch (step.kind) {
      case "intro":
        return (
          <>
            <small>
              Move your library to another Google account. Your books stay on
              this device. The old account&apos;s Drive is left as it is, so you
              can come back.
            </small>
            <button
              className="settings-primary"
              onClick={() => void finishHere()}
            >
              Choose account
            </button>
            <button className="settings-link" onClick={close}>
              Cancel
            </button>
          </>
        );
      case "finishing":
        return (
          <p className="settings-note" role="status">
            Finishing sync with {current ?? "this account"}...
          </p>
        );
      case "waiting":
        return (
          <>
            <p className="settings-note" role="status">
              {step.books === 1
                ? "1 book is still only in your old Drive."
                : `${step.books} books are still only in your old Drive.`}{" "}
              Wait for them to download here, or move without them.
            </p>
            <button className="settings-primary" onClick={close}>
              Wait
            </button>
            <button className="settings-link" onClick={() => void move()}>
              Move anyway
            </button>
          </>
        );
      case "picking":
        return isAndroid ? (
          <p className="settings-note" role="status">
            Switching...
          </p>
        ) : (
          <>
            <p className="settings-note" role="status">
              Choose the account in your browser, then come back here.
            </p>
            <button
              className="settings-link"
              onClick={() =>
                void cancelSignIn().catch((e: unknown) =>
                  logFailure("SWITCH cancel failed", e),
                )
              }
            >
              Cancel
            </button>
          </>
        );
      case "merge":
        return (
          <>
            <p className="settings-note" role="status">
              {mergeQuestion(step.email, step.devices)}
            </p>
            <button className="settings-primary" onClick={() => decide(true)}>
              Merge
            </button>
            <button className="settings-link" onClick={() => decide(false)}>
              Cancel
            </button>
          </>
        );
      case "failed":
        return (
          <>
            <p className="settings-error" role="alert">
              {step.message}
            </p>
            <button className="settings-link" onClick={close}>
              Close
            </button>
          </>
        );
    }
  }
}
