// The search inside the open book: the query, its results as they come in,
// the match being looked at, and the way back to where the reader was.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { logFailure } from "../../util/log";
import type { FoliateView, LoadEvent, RelocateDetail } from "../engine/foliate";
import { toInitTarget, toLocator, type InitTarget } from "../engine/locator";
import { findInBook, type Hit } from "./findInBook";
import { clearMarks, markDocument, shownDocuments } from "./findMarks";
import { foldQuery } from "./fold";

/** A pause in typing this long starts the search. */
const TYPING_MS = 300;

export interface FindResults {
  /** The words these results are for; "" before the first search. */
  query: string;
  hits: readonly Hit[];
  /** How much of the book has been searched, 0 to 1. */
  progress: number;
  running: boolean;
  more: boolean;
  empty: number;
  failed: number;
}

const NONE: FindResults = {
  query: "",
  hits: [],
  progress: 0,
  running: false,
  more: false,
  empty: 0,
  failed: 0,
};

interface Origin {
  target: InitTarget;
  label: string;
}

export function useFind({
  view,
  location,
  open,
  onJump,
}: {
  view: FoliateView | null;
  location: RelocateDetail | null;
  /** The search sheet is open. */
  open: boolean;
  onJump: (move: Promise<unknown>) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(NONE);
  /** The match on the page, as an index in `hits`. */
  const [active, setActive] = useState<number | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const abort = useRef<AbortController | null>(null);
  const typing = useRef(0);

  function stop() {
    window.clearTimeout(typing.current);
    abort.current?.abort();
    abort.current = null;
    setResults((r) => (r.running ? { ...r, running: false } : r));
  }

  async function run(words: string) {
    stop();
    setActive(null);
    if (!view || !foldQuery(words)) return setResults(NONE);
    const mine = new AbortController();
    abort.current = mine;
    setResults({ ...NONE, query: words, running: true });
    try {
      for await (const batch of findInBook(view, words, mine.signal)) {
        if (mine.signal.aborted) return;
        const { hits, ...counts } = batch;
        setResults((r) => ({ ...r, ...counts, hits: [...r.hits, ...hits] }));
      }
    } catch (e) {
      logFailure("FIND_FAILED", e);
      setResults((r) => ({ ...r, failed: r.failed + 1 }));
    }
    if (abort.current === mine) stop();
  }

  function type(words: string) {
    setQuery(words);
    window.clearTimeout(typing.current);
    // The old results stay until the new ones start, but stop growing.
    abort.current?.abort();
    typing.current = window.setTimeout(() => void run(words), TYPING_MS);
  }

  function submit() {
    if (query !== results.query) void run(query);
  }

  function goTo(index: number) {
    const hit = results.hits[index];
    if (!hit || !view) return;
    setActive(index);
    onJump(view.goTo(hit.place));
  }

  /** The bar goes and the reader stays here. The results are kept. */
  function end() {
    stop();
    setActive(null);
    setOrigin(null);
  }

  function goBack() {
    if (view && origin) onJump(view.goTo(origin.target));
    end();
  }

  const opened = () => {
    // Before the keyboard comes up: on a phone it can move the page.
    if (active === null && view && location)
      setOrigin(originOf(view, location));
    // Closing the sheet stopped this search half way, or before it began.
    const { running, more, progress } = results;
    const unfinished = !running && !more && progress < 1;
    if (query && (query !== results.query || unfinished)) void run(query);
  };
  const closed = () => {
    // After a tap on a result the search goes on behind the page.
    if (active === null) stop();
  };
  const handlers = useRef({ opened, closed, stop });
  useLayoutEffect(() => {
    handlers.current = { opened, closed, stop };
  });
  useEffect(() => {
    if (!open) return;
    handlers.current.opened();
    return () => handlers.current.closed();
  }, [open]);
  useEffect(() => () => handlers.current.stop(), []);

  const current = active === null ? null : results.hits[active];
  const words = results.query;
  useEffect(() => {
    if (!view || !current) return;
    const paint = () => {
      for (const [doc, section] of shownDocuments(view))
        markDocument(doc, section, words, current);
    };
    // A chapter just loaded, before it shows; and a PDF page's text, which
    // is drawn after its picture and again at each new size.
    const onLoad = (e: Event) => {
      const { doc, index } = (e as LoadEvent).detail;
      markDocument(doc, index, words, current);
    };
    paint();
    view.addEventListener("load", onLoad);
    window.addEventListener("readmax-pdf-text", paint);
    return () => {
      view.removeEventListener("load", onLoad);
      window.removeEventListener("readmax-pdf-text", paint);
      clearMarks(view);
    };
  }, [view, words, current]);

  return {
    query,
    results,
    active,
    backLabel: origin?.label ?? null,
    type,
    submit,
    goTo,
    goBack,
    end,
  };
}

export type Find = ReturnType<typeof useFind>;

function originOf(view: FoliateView, location: RelocateDetail): Origin | null {
  const place = toLocator(location, view.isFixedLayout);
  if (!place) return null;
  const label =
    place.kind === "page"
      ? `page ${place.index + 1}`
      : `${Math.round(place.fraction * 100)}%`;
  return { target: toInitTarget(place), label };
}
