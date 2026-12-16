// Check for updates, in Settings > About: the same check the app runs on
// start, on request, with its answer shown here.
import { isAndroid } from "../ui/platform";
import type { UpdateState } from "./useUpdate";

export function UpdateCheck({
  state,
  onCheck,
  onInstall,
}: {
  state: UpdateState;
  onCheck: () => void;
  onInstall: () => void;
}) {
  const busy = state.kind === "checking" || state.kind === "installing";
  const found = state.kind === "available" || state.kind === "permission";
  return (
    <div className="update-check">
      <p className="settings-note" role="status">
        {answer(state)}
      </p>
      {found ? (
        <button className="primary" onClick={onInstall}>
          {isAndroid ? "Install" : "Install and restart"}
        </button>
      ) : (
        <button onClick={onCheck} disabled={busy}>
          Check for updates
        </button>
      )}
    </div>
  );
}

function answer(state: UpdateState): string {
  switch (state.kind) {
    case "idle":
      return "";
    case "checking":
      return "Checking...";
    case "current":
      return "You have the newest version.";
    case "off":
      return "This build does not update itself.";
    case "available":
      return `Readmax ${state.version} is available.`;
    case "installing":
      return state.percent === null
        ? "Downloading update..."
        : `Downloading update: ${state.percent}%`;
    case "permission":
      return `Android asks first: turn on "Allow from this source" for Readmax, then install ${state.version}.`;
    case "handedOff":
      return `Readmax ${state.version} downloaded. Tap Update in Android's prompt.`;
    case "failed":
      return `Update failed: ${state.message}`;
  }
}
