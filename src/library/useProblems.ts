// The library's problems for the screen: read again whenever the books are.
import { useCallback, useEffect, useMemo, useState } from "react";
import { onSettingsSynced, settingsChanged, touches } from "../sync/signals";
import { logFailure } from "../util/log";
import type { BookEntry } from "./books";
import { loadKept, saveKept } from "./kept";
import {
  countProblems,
  findProblems,
  libraryProblems,
  type Problems,
  type Recorded,
} from "./problems";

const NOTHING: Recorded = { failures: [], extras: [] };

export interface ProblemsState {
  problems: Problems;
  count: number;
  /** "Keep both": these never show again, on any device. */
  keep: (keys: string[]) => void;
}

export function useProblems(books: BookEntry[] | null): ProblemsState {
  const [recorded, setRecorded] = useState<Recorded>(NOTHING);
  const [kept, setKept] = useState(() => new Set(loadKept()));

  useEffect(() => {
    if (!books) return;
    let live = true;
    libraryProblems().then(
      (r) => live && setRecorded(r),
      (e: unknown) => logFailure("PROBLEMS_LOAD_FAILED", e),
    );
    return () => {
      live = false;
    };
  }, [books]);

  useEffect(
    () =>
      onSettingsSynced((keys) => {
        if (touches(keys, "library.kept.")) setKept(new Set(loadKept()));
      }),
    [],
  );

  const keep = useCallback((keys: string[]) => {
    const next = new Set([...loadKept(), ...keys]);
    saveKept(next);
    setKept(next);
    settingsChanged();
  }, []);

  const problems = useMemo(
    () => findProblems(books ?? [], recorded, kept),
    [books, recorded, kept],
  );
  return { problems, count: countProblems(problems), keep };
}
