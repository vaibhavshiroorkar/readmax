// Opens books that arrive from outside Readmax: at start, and whenever more
// come in while it runs (a second Open with on Windows, a share on Android).
import { addPluginListener } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import { isAndroid } from "../../ui/platform";
import { logFailure } from "../../util/log";
import { openIncoming, planIncoming, type IncomingPlan } from "../incoming";

export function useIncomingBooks(onPlan: (plan: IncomingPlan) => void) {
  const latest = useRef(onPlan);
  useEffect(() => {
    latest.current = onPlan;
  });

  useEffect(() => {
    // Rust hands each book out once, so a result is never dropped, even
    // after this effect is cleaned up (StrictMode runs it twice).
    const check = () =>
      openIncoming().then(
        (result) => latest.current(planIncoming(result)),
        (e: unknown) =>
          latest.current({
            open: null,
            offerAdd: false,
            notice: null,
            error: logFailure("INCOMING_FAILED", e),
          }),
      );
    void check();
    const stop = isAndroid
      ? addPluginListener("library", "incoming", check).then(
          (l) => () => void l.unregister(),
        )
      : listen("books:incoming", check);
    return () => {
      stop.then(
        (f) => f(),
        (e: unknown) => logFailure("INCOMING listen", e),
      );
    };
  }, []);
}
