import { lazy, Suspense, useEffect, useState } from "react";
import { BENCH_AUTORUN } from "./bench/flags";
import type { BookEntry } from "./library/books";
import { LibraryScreen } from "./library/ui/LibraryScreen";
import { ReaderScreen } from "./reader/ui/ReaderScreen";
import { useSyncTriggers } from "./sync/useSync";
import { usePresence } from "./ui/presence";
import { keepOpenBook } from "./web/openBook";
import "./App.css";

// __BENCH_ENABLED__ is a compile-time constant (vite.config.ts). When it is false,
// the bundler drops this import along with the benchmark book.
const BenchScreen = __BENCH_ENABLED__
  ? lazy(() => import("./bench/BenchScreen"))
  : null;

export default function App() {
  const [bench, setBench] = useState(!!BenchScreen && BENCH_AUTORUN);
  const [reading, setReading] = useState<BookEntry | null>(null);
  // The book opened from outside Readmax that the reader offers to add.
  const [offerAdd, setOfferAdd] = useState<{ hash: string; at: number } | null>(
    null,
  );
  const reader = usePresence(reading);
  useSyncTriggers();

  // The library stays mounted under the reader, so closing a book lands
  // where you were. Its page must not scroll behind the book meanwhile.
  useEffect(() => {
    document.documentElement.classList.toggle("reading", reading !== null);
    if (__WEB__) keepOpenBook(reading?.hash ?? null);
  }, [reading]);

  if (bench && BenchScreen) {
    return (
      <Suspense fallback={null}>
        <BenchScreen onExit={() => setBench(false)} />
      </Suspense>
    );
  }
  return (
    <>
      <div className="app-library" inert={reading !== null}>
        <LibraryScreen
          active={reading === null}
          onOpen={setReading}
          onOpenIncoming={(entry, offer) => {
            setOfferAdd(offer ? { hash: entry.hash, at: Date.now() } : null);
            setReading(entry);
          }}
          onBench={BenchScreen ? () => setBench(true) : undefined}
        />
      </div>
      {reader.shown && (
        <div className={reader.leaving ? "app-reader leaving" : "app-reader"}>
          <ReaderScreen
            key={reader.shown.hash}
            entry={reader.shown}
            leaving={reader.leaving}
            offerAdd={offerAdd?.hash === reader.shown.hash ? offerAdd.at : 0}
            onExit={() => setReading(null)}
          />
        </div>
      )}
    </>
  );
}
