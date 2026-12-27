// Check for updates, in Settings > About: one card with the version, what
// the last check found and when, and the one action that fits. A failed
// check is said in the snackbar (updateSnack.ts); the card keeps its line.
import { Button } from "../settings/Section";
import { sinceText, useNow } from "../settings/SyncControls";
import { Icon } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import type { UpdateState } from "./useUpdate";

export interface UpdateCardText {
  title: string;
  line: string;
  button: { label: string; primary: boolean; busy: boolean } | null;
}

export function updateCard(
  state: UpdateState,
  version: string | null,
  checkedAt: number | null,
  now: number,
  android: boolean,
): UpdateCardText {
  const name = version ? `Readmax ${version}` : "Readmax";
  const check = (busy = false) => ({ label: "Check", primary: false, busy });
  const install = (label: string) => ({ label, primary: true, busy: false });
  const checked = checkedAt
    ? `Checked ${sinceText(checkedAt, now)}.`
    : "Not checked yet.";
  switch (state.kind) {
    case "idle":
    case "failed":
      return { title: name, line: checked, button: check() };
    case "checking":
      return { title: name, line: "Checking...", button: check(true) };
    case "current":
      return { title: name, line: `Up to date. ${checked}`, button: check() };
    case "off":
      return {
        title: `${name} (dev)`,
        line: "Dev build: updates are off.",
        button: null,
      };
    case "available":
      return {
        title: `Version ${state.version} available`,
        line: version ? `You have ${version}.` : "",
        button: install(
          android ? "Download and install" : "Install and restart",
        ),
      };
    case "installing":
      return {
        title: `Downloading ${state.version}`,
        line: state.percent === null ? "Starting..." : `${state.percent}%`,
        button: null,
      };
    case "permission":
      return {
        title: `Version ${state.version} available`,
        line: "Allow installs from Readmax, then tap Install.",
        button: install("Install"),
      };
    case "handedOff":
      return {
        title: `${state.version} downloaded`,
        line: "Tap Update in Android's prompt.",
        button: null,
      };
  }
}

/** The About row's line in the Settings list. */
export function aboutHint(state: UpdateState, version: string | null): string {
  if (state.kind === "available" || state.kind === "permission")
    return `Update: ${state.version}`;
  if (!version) return "Version and licences";
  if (state.kind === "current") return `${version}, up to date`;
  return `Version ${version}`;
}

export function UpdateCheck({
  state,
  version,
  checkedAt,
  onCheck,
  onInstall,
}: {
  state: UpdateState;
  version: string | null;
  checkedAt: number | null;
  onCheck: () => void;
  onInstall: () => void;
}) {
  const now = useNow();
  const card = updateCard(state, version, checkedAt, now, isAndroid);
  const found = state.kind === "available" || state.kind === "permission";
  return (
    <div className="settings-card update-card">
      <Icon name={state.kind === "current" ? "check" : "refresh"} size={22} />
      <span className="settings-row-text" role="status">
        {card.title}
        {card.line && <small>{card.line}</small>}
        {state.kind === "installing" && (
          <progress max={100} value={state.percent ?? undefined} />
        )}
      </span>
      {card.button && (
        <Button
          kind={card.button.primary ? "main" : "quiet"}
          disabled={card.button.busy}
          onClick={found ? onInstall : onCheck}
        >
          {card.button.label}
        </Button>
      )}
    </div>
  );
}
