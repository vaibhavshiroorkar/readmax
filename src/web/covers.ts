// Covers in a browser are files that only code can read, so each becomes a
// blob address while its tile is near the screen. The library draws every
// tile, and reading thousands of covers at once would take seconds.
// The apps' build reads this file too, so nothing here may import session.ts.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type RefObject } from "react";
import { logFailure } from "../util/log";

/** How far outside the screen a cover is read, so scrolling meets it ready. */
const NEAR = "600px";
/** An address no picture has: the image fails, as for a lost file. */
const NO_PICTURE = "data:,";

export function useCoverSrc(
  url: string | null,
  image: RefObject<HTMLImageElement | null>,
): string | undefined {
  // With its url: a cover given back leaves a dead address behind.
  const [read, setRead] = useState<{ url: string; src: string }>();
  useEffect(() => {
    const element = image.current;
    if (!url || !element) return;
    let made: string | null = null;
    let live = true;
    const load = async () => {
      const path = url.replace(/\?.*/, "");
      const blob = await invoke<Blob | null>("cover_file", { path });
      if (!live) return;
      if (blob) made = URL.createObjectURL(blob);
      setRead({ url, src: made ?? NO_PICTURE });
    };
    const near = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        near.disconnect();
        load().catch((e: unknown) => logFailure("COVER_READ_FAILED", e));
      },
      { rootMargin: NEAR },
    );
    near.observe(element);
    return () => {
      live = false;
      near.disconnect();
      if (made) URL.revokeObjectURL(made);
    };
  }, [url, image]);
  return read?.url === url ? read?.src : undefined;
}
