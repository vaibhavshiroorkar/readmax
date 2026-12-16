import type { ReactNode } from "react";
import { Icon } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import type { UpdateState } from "./useUpdate";

export function UpdateBanner({
  state,
  onInstall,
  onDismiss,
}: {
  state: UpdateState;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const body = bannerBody(state, onInstall);
  if (!body) return null;
  return (
    <div
      className={
        state.kind === "failed"
          ? "update-banner update-failed"
          : "update-banner"
      }
      role={state.kind === "failed" ? "alert" : "status"}
    >
      {body}
      <button
        className="update-dismiss"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={onDismiss}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** The banner's text and button, or null when it stays out of the library:
 *  a check from About answers there. */
function bannerBody(state: UpdateState, onInstall: () => void): ReactNode {
  switch (state.kind) {
    case "idle":
    case "checking":
    case "current":
    case "off":
      return null;
    case "available":
      return (
        <>
          <span className="update-text">
            Readmax {state.version} is available.
          </span>
          <button onClick={onInstall}>
            {isAndroid ? "Download and install" : "Install and restart"}
          </button>
        </>
      );
    case "installing":
      return (
        <span className="update-text">
          Downloading update
          {state.percent === null ? "..." : `: ${state.percent}%`}
        </span>
      );
    case "permission":
      return (
        <>
          <span className="update-text">
            Android asks first: turn on "Allow from this source" for Readmax,
            then come back.
          </span>
          <button onClick={onInstall}>Install {state.version}</button>
        </>
      );
    case "handedOff":
      return (
        <span className="update-text">
          Readmax {state.version} downloaded. Tap Update in Android's prompt.
        </span>
      );
    case "failed":
      return (
        <span className="update-text">Update failed: {state.message}</span>
      );
  }
}
