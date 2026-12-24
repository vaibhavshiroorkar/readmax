// Windows: Google results in a sheet over the open book. Native code draws
// Google above the page, in the space (.google-hole) the sheet leaves for it,
// so it can only show while the sheet stands still.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { boundsOf, watchBounds } from "../../ui/bounds";
import { Icon } from "../../ui/Icon";
import { reducedMotion } from "../../ui/presence";
import { Sheet } from "../../ui/Sheet";
import { logFailure } from "../../util/log";
import {
  closeGoogle,
  googleBack,
  googleInBrowser,
  onGoogleEscape,
  openGoogle,
  placeGoogle,
  searchInBrowser,
  showGoogle,
} from "./api";
import "./GoogleSheet.css";

/** The sheet's entrance: sheet-up in sheet.css takes 0.3s. */
export const ENTER_MS = 300;

export function GoogleSheet({
  text,
  leaving = false,
  onClose,
  onError,
}: {
  text: string;
  leaving?: boolean;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const hole = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ onClose, onError });
  useLayoutEffect(() => {
    latest.current = { onClose, onError };
  });
  const fail = (tag: string) => (e: unknown) => setError(logFailure(tag, e));

  useEffect(() => {
    const el = hole.current;
    if (leaving || !el) return;
    let live = true;
    let opening: Promise<boolean> | null = null;
    let stopPlacing: (() => void) | null = null;

    const fallBack = async (e: unknown) => {
      logFailure("GOOGLE_SHEET_FAILED, using the browser", e);
      if (!live) return;
      latest.current.onClose();
      await searchInBrowser(text).catch((e: unknown) =>
        latest.current.onError(
          `Could not open the search: ${logFailure("SEARCH_FAILED", e)}`,
        ),
      );
    };
    const open = async () => {
      try {
        await openGoogle(text, boundsOf(el));
      } catch (e) {
        await fallBack(e);
        return false;
      }
      if (live)
        stopPlacing = watchBounds(el, (b) => {
          placeGoogle(b).catch(fail("GOOGLE_PLACE_FAILED"));
        });
      return true;
    };
    const landed = window.setTimeout(
      () => {
        opening = open();
      },
      reducedMotion() ? 0 : ENTER_MS,
    );
    return () => {
      live = false;
      window.clearTimeout(landed);
      stopPlacing?.();
      // Waits for an open still under way, or Google would stay behind.
      void opening
        ?.then((opened) => (opened ? closeGoogle() : undefined))
        .catch((e: unknown) => logFailure("GOOGLE_CLOSE_FAILED", e));
    };
  }, [text, leaving]);

  useEffect(() => {
    let live = true;
    let stop: (() => void) | null = null;
    onGoogleEscape(() => latest.current.onClose()).then((s) => {
      if (live) stop = s;
      else s();
    }, fail("GOOGLE_LISTEN_FAILED"));
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  return (
    <Sheet
      title="Google"
      className="google-sheet"
      leaving={leaving}
      onClose={onClose}
      onDragging={(dragging) =>
        void showGoogle(!dragging).catch(fail("GOOGLE_SHOW_FAILED"))
      }
      before={
        <button
          className="google-btn"
          aria-label="Back"
          title="Back"
          onClick={() => void googleBack().catch(fail("GOOGLE_BACK_FAILED"))}
        >
          <Icon name="back" size={22} />
        </button>
      }
      after={
        <>
          <button
            className="google-btn"
            aria-label="Open in browser"
            title="Open in browser"
            onClick={() =>
              void googleInBrowser().catch(fail("GOOGLE_BROWSER_FAILED"))
            }
          >
            <Icon name="external" size={20} />
            Open in browser
          </button>
          <button
            className="google-btn"
            aria-label="Close"
            title="Close"
            onClick={onClose}
          >
            <Icon name="close" size={22} />
          </button>
        </>
      }
    >
      {error && (
        <p className="google-error" role="alert">
          {error}
        </p>
      )}
      <div className="google-hole" ref={hole} />
    </Sheet>
  );
}
