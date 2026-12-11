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
          <span>ReadMax {state.version} is available.</span>
          <button onClick={onInstall}>Install and restart</button>
        </div>
      );
    case "installing":
      return (
        <div className="update-banner" role="status">
          Downloading update
          {state.percent === null ? "..." : `: ${state.percent}%`}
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
