// Loads a book's bytes with its saved place, and the fonts you added.
import { useEffect, useState } from "react";
import {
  getPosition,
  readBook,
  toFile,
  type BookEntry,
} from "../../library/books";
import { logFailure } from "../../util/log";
import { toInitTarget } from "../engine/locator";
import { loadUserFonts, type FontFile } from "../settings/userFonts";

export type Load =
  | { kind: "loading" }
  | { kind: "ready"; file: File; start: string | number | null }
  | { kind: "failed"; message: string };

export function useBookFile(entry: BookEntry) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  useEffect(() => {
    let cancelled = false;
    Promise.all([readBook(entry.hash), getPosition(entry.hash)])
      .then(([bytes, position]) => {
        if (cancelled) return;
        setLoad({
          kind: "ready",
          file: toFile(entry, bytes),
          start: position ? toInitTarget(position.locator) : null,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLoad({
            kind: "failed",
            message: logFailure("OPEN_FAILED", error),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [entry]);
  return [load, setLoad] as const;
}

export function useUserFonts() {
  const [userFonts, setUserFonts] = useState<readonly FontFile[]>([]);
  useEffect(() => {
    let cancelled = false;
    loadUserFonts().then(
      (files) => {
        if (!cancelled) setUserFonts(files);
      },
      (error: unknown) => logFailure("FONTS load failed", error),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return [userFonts, setUserFonts] as const;
}
