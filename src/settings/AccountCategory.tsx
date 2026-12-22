// Account: sign in with Google, and sync your place in each book.
import { useEffect, useState } from "react";
import {
  accessToken,
  cancelSignIn,
  openPermissions,
  signIn,
  signOut,
  whoAmI,
} from "../account/google";
import { syncNow } from "../sync/sync";
import { clearAccountChoice } from "../sync/accountDirection";
import { isAndroid } from "../ui/platform";
import { logFailure } from "../util/log";
import { setBookSyncOn } from "../sync/books/bookSync";
import { Section } from "./Section";
import { SyncSection } from "./SyncSection";
import { SwitchAccount } from "./SwitchAccount";
import { useSyncStatus } from "../sync/useSync";

type State =
  | { kind: "checking" }
  | { kind: "signedOut"; left?: boolean }
  | { kind: "signingIn" }
  | { kind: "signedIn"; name: string | null }
  | { kind: "failed"; message: string };

async function current(): Promise<State> {
  const token = await accessToken();
  if (!token) return { kind: "signedOut" };
  return { kind: "signedIn", name: await whoAmI(token) };
}

export function AccountCategory() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const { movedTo } = useSyncStatus();

  useEffect(() => {
    let live = true;
    current().then(
      (s) => live && setState(s),
      (e: unknown) =>
        live &&
        setState({
          kind: "failed",
          message: logFailure("ACCOUNT check failed", e),
        }),
    );
    return () => {
      live = false;
    };
  }, []);

  async function startSignIn() {
    setState({ kind: "signingIn" });
    try {
      // One Google screen for both parts; both start on.
      await signIn({ books: true, pick: true });
      setBookSyncOn(true);
      setState(await current());
      void syncNow();
    } catch (e) {
      setState({
        kind: "failed",
        message: logFailure("ACCOUNT sign-in failed", e),
      });
    }
  }

  async function startSignOut() {
    try {
      await signOut();
      // Book sync needs the account; the books here stay.
      setBookSyncOn(false);
      clearAccountChoice();
      setState({ kind: "signedOut", left: true });
    } catch (e) {
      setState({
        kind: "failed",
        message: logFailure("ACCOUNT sign-out failed", e),
      });
    }
  }

  return state.kind === "signedIn" ? (
    <>
      <Section title="Google account">
        <p className="settings-item">{state.name ?? "Signed in"}</p>
      </Section>
      <SwitchAccount
        current={state.name}
        movedTo={movedTo}
        onSwitched={(name) => setState({ kind: "signedIn", name })}
      />
      <SyncSection />
      <button
        className="settings-link settings-after"
        onClick={() => void startSignOut()}
      >
        Sign out
      </button>
    </>
  ) : (
    <Section title="Google account">
      <div className="settings-item">
        <small>Sync your books and reading places across devices.</small>
        {body()}
      </div>
    </Section>
  );

  function body() {
    switch (state.kind) {
      case "checking":
        return <p className="settings-note">Checking...</p>;
      case "signedOut":
        return (
          <>
            {state.left && (
              <>
                <p className="settings-note" role="status">
                  Signed out on this device. Your other devices keep syncing. To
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
