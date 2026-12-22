// Account: sign in with Google, move to another account, and sync. Signed
// out, the whole library stays and works
// (docs/superpowers/specs/2026-12-22-sign-in-choice-design.md).
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import {
  accessToken,
  cancelSignIn,
  openPermissions,
  signOut,
  whoAmI,
} from "../account/google";
import { clearAccountChoice } from "../sync/accountDirection";
import { stopUploads } from "../sync/books/backgroundUploads";
import { setBookSyncOn } from "../sync/books/bookSync";
import type { Choice } from "../sync/join";
import { noteAccount } from "../sync/keptOut";
import type { Question, SwitchResult } from "../sync/switchAccount";
import { useSyncStatus } from "../sync/useSync";
import { Icon } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { joinAccount, resultNote } from "./joinAccount";
import { KeptApart } from "./KeptApart";
import { count, LibraryChoice } from "./LibraryChoice";
import { Section } from "./Section";
import { SwitchAccount } from "./SwitchAccount";
import { SyncSection } from "./SyncSection";

type State =
  | { kind: "checking" }
  /** `books`: just signed out, with this many still here. */
  | { kind: "signedOut"; books?: number }
  | { kind: "signingIn" }
  | { kind: "signedIn"; name: string | null }
  | { kind: "failed"; message: string };

interface Asked {
  question: Question;
  answer(choice: Choice | null): void;
}

async function current(): Promise<State> {
  const token = await accessToken();
  if (!token) return { kind: "signedOut" };
  const name = await whoAmI(token);
  if (name) noteAccount(localStorage, name);
  return { kind: "signedIn", name };
}

const failure = (what: string, e: unknown): State => ({
  kind: "failed",
  message: logFailure(what, e),
});

const stillHere = (books: number) =>
  books
    ? `Your ${count(books, "book")}, reading places and settings are still here.`
    : "Your settings are still here.";

export function AccountCategory() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [moving, setMoving] = useState(false);
  const [said, setSaid] = useState<string>();
  const [asked, setAsked] = useState<Asked | null>(null);
  const waiting = useRef<Asked | null>(null);
  const open = useRef(false);
  const { movedTo } = useSyncStatus();

  useEffect(() => {
    open.current = true;
    current().then(
      (s) => open.current && setState(s),
      (e: unknown) =>
        open.current && setState(failure("ACCOUNT check failed", e)),
    );
    return () => {
      open.current = false;
      // Nobody is left to answer: that is a Cancel.
      waiting.current?.answer(null);
    };
  }, []);

  function choose(question: Question): Promise<Choice | null> {
    if (!open.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      const next: Asked = {
        question,
        answer(choice) {
          waiting.current = null;
          setAsked(null);
          resolve(choice);
        },
      };
      waiting.current = next;
      setAsked(next);
    });
  }

  function done(result: SwitchResult | null) {
    setMoving(false);
    if (!result) return;
    setSaid(resultNote(result));
    if (result.kind === "joined" || result.kind === "resumed")
      setState({ kind: "signedIn", name: result.to });
    else if (state.kind !== "signedIn") setState({ kind: "signedOut" });
  }

  async function startSignIn() {
    setSaid(undefined);
    setState({ kind: "signingIn" });
    try {
      done(await joinAccount({ choose, picking: () => {} }));
    } catch (e) {
      setState(failure("ACCOUNT sign-in failed", e));
    }
  }

  async function startSignOut() {
    setSaid(undefined);
    try {
      // First: the job goes on with Readmax closed, and after a restart.
      await stopUploads();
      await signOut();
      // Book sync needs the account; the books here stay.
      setBookSyncOn(false);
      clearAccountChoice();
      const lib = await invoke<{ books: unknown[] }>("book_sync_library");
      setState({ kind: "signedOut", books: lib.books.length });
    } catch (e) {
      setState(failure("ACCOUNT sign-out failed", e));
    }
  }

  const note = said && (
    <p className="settings-note settings-after" role="status">
      {said}
    </p>
  );

  return (
    <>
      {asked && (
        <LibraryChoice question={asked.question} onAnswer={asked.answer} />
      )}
      {/* Hidden, not gone: the move under way lives in it. */}
      <div className="account-page" hidden={asked !== null}>
        {state.kind === "signedIn" ? signedIn(state.name) : signedOutCard()}
      </div>
    </>
  );

  function signedIn(name: string | null) {
    return (
      <>
        <Section title="Google account">
          <p className="settings-item">{name ?? "Signed in"}</p>
          {!moving && (
            <>
              <AccountRow
                label="Move to another account"
                hint="Take your library and sync with you"
                onClick={() => {
                  setSaid(undefined);
                  setMoving(true);
                }}
              />
              <AccountRow
                label="Sign out"
                hint="Your books stay on this device"
                onClick={() => void startSignOut()}
              />
            </>
          )}
        </Section>
        {note}
        {moving && (
          <SwitchAccount current={name} choose={choose} onDone={done} />
        )}
        {movedTo && !moving && (
          <Section title="Library moved">
            <div className="settings-item">
              <small>
                Your library moved to {movedTo}. This device still syncs with{" "}
                {name ?? "the old account"}.
              </small>
              <button
                className="settings-primary"
                onClick={() => setMoving(true)}
              >
                Move this device too
              </button>
            </div>
          </Section>
        )}
        <KeptApart />
        <SyncSection />
      </>
    );
  }

  function signedOutCard() {
    return (
      <Section title="Google account">
        <div className="settings-item">
          <small>
            Sync your books and reading places across devices. Without an
            account, everything stays on this device.
          </small>
          {body()}
        </div>
      </Section>
    );
  }

  function body() {
    switch (state.kind) {
      case "checking":
        return <p className="settings-note">Checking...</p>;
      case "signedOut":
        return (
          <>
            {state.books !== undefined && (
              <>
                <p className="settings-note" role="status">
                  Signed out on this device. {stillHere(state.books)} Sign in to
                  any account to sync them. Your other devices keep syncing; to
                  end Readmax's access on all of them, remove it at Google.
                </p>
                <button
                  className="settings-link"
                  onClick={() =>
                    void openPermissions().catch((e: unknown) =>
                      logFailure("ACCOUNT permissions page failed", e),
                    )
                  }
                >
                  Google permissions
                </button>
              </>
            )}
            {note}
            <button
              className="settings-primary"
              onClick={() => void startSignIn()}
            >
              Sign in with Google
            </button>
          </>
        );
      case "signingIn":
        return isAndroid ? (
          <p className="settings-note" role="status">
            Signing in...
          </p>
        ) : (
          <>
            <p className="settings-note" role="status">
              Finish signing in in your browser, then come back here.
            </p>
            <button
              className="settings-link"
              onClick={() =>
                void cancelSignIn().catch((e: unknown) =>
                  logFailure("ACCOUNT cancel failed", e),
                )
              }
            >
              Cancel
            </button>
          </>
        );
      case "signedIn":
        return null;
      case "failed":
        return (
          <>
            <p className="settings-error" role="alert">
              {state.message}
            </p>
            <button
              className="settings-link"
              onClick={() => void startSignIn()}
            >
              Try again
            </button>
          </>
        );
    }
  }
}

function AccountRow({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint: string;
  onClick(): void;
}) {
  return (
    <button className="account-row" onClick={onClick}>
      <span>
        {label}
        <small>{hint}</small>
      </span>
      <Icon name="chevron" size={20} />
    </button>
  );
}
