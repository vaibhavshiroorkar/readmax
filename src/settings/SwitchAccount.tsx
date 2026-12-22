// Account: move the library to another Google account
// (docs/superpowers/specs/2026-12-22-switch-account-design.md). One card
// walks through it: finish syncing here, pick the account, ask before
// joining a library already there, then sync into the new account.
import { useEffect, useRef, useState } from "react";
import {
  accessToken,
  beginSwitch,
  cancelSignIn,
  cancelSwitch,
  commitSwitch,
  whoAmI,
} from "../account/google";
import * as drive from "../sync/drive";
import { clearUploads } from "../sync/books/backgroundUploads";
import { holdSync } from "../sync/hold";
import {
  bookSyncNow,
  booksOnlyInDrive,
  bookSyncStatus,
  setBookSyncOn,
} from "../sync/books/bookSync";
import { accountSwitched, deviceId, syncNow, syncStatus } from "../sync/sync";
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
  | { kind: "moving" }
  | { kind: "merge"; email: string; devices: number }
  | { kind: "failed"; message: string };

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
  const open = useRef(false);
  const picking = useRef(false);

  // Leaving the page is a Cancel: nobody is left to answer the question.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      answer.current?.(false);
      if (picking.current && !isAndroid)
        cancelSignIn().catch((e: unknown) =>
          logFailure("SWITCH cancel failed", e),
        );
    };
  }, []);

  async function finishHere() {
    setStep({ kind: "finishing" });
    try {
      await syncNow();
      await bookSyncNow();
      const failed = syncStatus().error ?? bookSyncStatus().error;
      if (failed) {
        setStep({
          kind: "failed",
          message: `Could not finish syncing first. ${failed}`,
        });
        return;
      }
      const away = await booksOnlyInDrive();
      if (!open.current) return;
      if (away > 0) setStep({ kind: "waiting", books: away });
      else await move();
    } catch (e) {
      setStep({ kind: "failed", message: logFailure("SWITCH sync", e) });
    }
  }

  async function move() {
    setStep({ kind: "picking" });
    holdSync(true);
    try {
      // Runs already under way end with the account they began with.
      await Promise.all([syncNow(), bookSyncNow()]);
      // The next book sync gives the job its list back.
      await clearUploads();
      const result = await switchAccount({
        store: drive,
        device: deviceId(),
        storage: localStorage,
        now: Date.now,
        oldToken: () => accessToken(),
        whoAmI,
        async begin(from) {
          picking.current = true;
          try {
            return await beginSwitch(from);
          } finally {
            picking.current = false;
          }
        },
        commit: commitSwitch,
        cancel: cancelSwitch,
        confirmMerge: (email, devices) =>
          new Promise<boolean>((resolve) => {
            if (!open.current) return resolve(false);
            answer.current = resolve;
            setStep({ kind: "merge", email, devices });
          }),
      });
      holdSync(false);
      if (result.kind === "switched") {
        // Books come along as at first sign-in: the new Drive gets them.
        setBookSyncOn(true);
        accountSwitched();
        onSwitched(result.to);
      }
      setStep({ kind: "closed", note: resultNote(result) });
    } catch (e) {
      setStep({ kind: "failed", message: logFailure("SWITCH failed", e) });
    } finally {
      holdSync(false);
    }
  }

  function decide(merge: boolean) {
    answer.current?.(merge);
    answer.current = null;
    setStep({ kind: merge ? "moving" : "closed" });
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
              Let them download here first, or move without them.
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
      case "moving":
        return (
          <p className="settings-note" role="status">
            Switching...
          </p>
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
