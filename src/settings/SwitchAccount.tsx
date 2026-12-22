// Account: move the library to another Google account
// (docs/superpowers/specs/2026-12-22-switch-account-design.md). One card
// walks through it: finish syncing here, then pick the account. The page
// asks the question, if there is one (LibraryChoice.tsx).
import { useEffect, useRef, useState } from "react";
import { cancelSignIn } from "../account/google";
import {
  bookSyncNow,
  booksOnlyInDrive,
  bookSyncStatus,
} from "../sync/books/bookSync";
import type { SwitchResult } from "../sync/switchAccount";
import { syncNow, syncStatus } from "../sync/sync";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { joinAccount, type Choose } from "./joinAccount";
import { Section } from "./Section";

type Step =
  | { kind: "intro" }
  | { kind: "finishing" }
  | { kind: "waiting"; books: number }
  | { kind: "picking" }
  | { kind: "moving" }
  | { kind: "failed"; message: string };

export function SwitchAccount({
  current,
  choose,
  onDone,
}: {
  /** The account in use, by email. */
  current: string | null;
  /** Asks whose library to use; null once the page is left. */
  choose: Choose;
  /** Null: closed before an account was picked. */
  onDone(result: SwitchResult | null): void;
}) {
  const [step, setStep] = useState<Step>({ kind: "intro" });
  const open = useRef(false);
  const picking = useRef(false);

  // Leaving the page is a Cancel.
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (picking.current && !isAndroid) stopPicking();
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
    try {
      onDone(
        await joinAccount({
          choose,
          picking(now) {
            picking.current = now;
            setStep({ kind: now ? "picking" : "moving" });
          },
        }),
      );
    } catch (e) {
      setStep({ kind: "failed", message: logFailure("SWITCH failed", e) });
    }
  }

  return (
    <Section title="Move to another account">
      <div className="settings-item">{body()}</div>
    </Section>
  );

  function close() {
    onDone(null);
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
            <button className="settings-link" onClick={stopPicking}>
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

function stopPicking() {
  cancelSignIn().catch((e: unknown) => logFailure("SWITCH cancel failed", e));
}
