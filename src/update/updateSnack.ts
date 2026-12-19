// What the library's snackbar says about an update.
import type { SnackInput } from "../ui/snackStack";
import { isAndroid } from "../ui/platform";
import type { UpdateState } from "./useUpdate";

/** The message, or null when it stays out of the library: a check from
 *  About answers there. It stays until closed or the state moves on. */
export function updateSnack(
  state: UpdateState,
  onInstall: () => void,
  onDismiss: () => void,
): SnackInput | null {
  const say = (text: string, label?: string): SnackInput => ({
    text,
    sticky: true,
    action: label ? { label, run: onInstall } : undefined,
    onClose: onDismiss,
  });
  switch (state.kind) {
    case "idle":
    case "checking":
    case "current":
    case "off":
      return null;
    case "available":
      return say(
        `Readmax ${state.version} is available.`,
        isAndroid ? "Download and install" : "Install and restart",
      );
    case "installing":
      return say(
        `Downloading update${state.percent === null ? "..." : `: ${state.percent}%`}`,
      );
    case "permission":
      return say(
        `Android asks first: turn on "Allow from this source" for Readmax, then come back.`,
        `Install ${state.version}`,
      );
    case "handedOff":
      return say(
        `Readmax ${state.version} downloaded. Tap Update in Android's prompt.`,
      );
    case "failed":
      return {
        text: `Update failed: ${state.message}`,
        tone: "error",
        onClose: onDismiss,
      };
  }
}
