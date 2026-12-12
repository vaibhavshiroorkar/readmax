import { isAndroid } from "../ui/platform";
import type { UpdateState } from "./useUpdate";

export function UpdateBanner({
  state,
  onInstall,
}: {
  state: UpdateState;
  onInstall: () => void;
}) {
  switch (state.kind) {
    case "idle":
      return null;
    case "available":
      return (
        <div className="update-banner" role="status">
          <span>Readmax {state.version} is available.</span>
          <button onClick={onInstall}>
            {isAndroid ? "Download and install" : "Install and restart"}
          </button>
        </div>
      );
    case "installing":
      return (
        <div className="update-banner" role="status">
          Downloading update
          {state.percent === null ? "..." : `: ${state.percent}%`}
        </div>
      );
    case "permission":
      return (
        <div className="update-banner" role="status">
          <span>
            Android asks first: turn on "Allow from this source" for Readmax,
            then come back.
          </span>
          <button onClick={onInstall}>Install {state.version}</button>
        </div>
      );
    case "handedOff":
      return (
        <div className="update-banner" role="status">
          Readmax {state.version} downloaded. Tap Update in Android's prompt.
        </div>
      );
    case "failed":
      return (
        <div className="update-banner update-failed" role="alert">
          Update failed: {state.message}
        </div>
      );
  }
}
