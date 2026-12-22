// The folder downloads go to: the main folder, a setting in Rust that book
// sync uses too (docs/superpowers/specs/2026-12-15-book-sync-design.md,
// "Main folder"). Shared by both parts of Internet. Undefined while it loads.
import { useEffect, useState } from "react";
import type { Folder } from "../library/library";
import { loadMainFolder } from "../library/mainFolder";
import { logFailure } from "../util/log";

export function useSaveFolder(folders: Folder[]) {
  const [target, setTarget] = useState<Folder | null | undefined>();
  useEffect(() => {
    let live = true;
    loadMainFolder().then(
      (f) => live && setTarget(f),
      (e: unknown) => logFailure("MAIN_FOLDER load", e),
    );
    return () => {
      live = false;
    };
  }, [folders]);
  return { target };
}
