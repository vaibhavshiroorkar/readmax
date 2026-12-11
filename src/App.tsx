import { lazy, Suspense, useState } from "react";
import { BENCH_AUTORUN } from "./bench/flags";
import { HomeScreen } from "./home/HomeScreen";
import type { BookEntry } from "./library/books";
import { ReaderScreen } from "./reader/ReaderScreen";
import "./App.css";

// __BENCH_ENABLED__ is a compile-time constant (vite.config.ts). When it is false,
// the bundler drops this import along with the benchmark book.
const BenchScreen = __BENCH_ENABLED__
  ? lazy(() => import("./bench/BenchScreen"))
  : null;

type Screen =
  { kind: "home" } | { kind: "reader"; entry: BookEntry } | { kind: "bench" };

export default function App() {
  const [screen, setScreen] = useState<Screen>(
    BenchScreen && BENCH_AUTORUN ? { kind: "bench" } : { kind: "home" },
  );
  const home = () => setScreen({ kind: "home" });

  if (screen.kind === "bench" && BenchScreen) {
    return (
      <Suspense fallback={null}>
        <BenchScreen onExit={home} />
      </Suspense>
    );
  }
  if (screen.kind === "reader") {
    return (
      <ReaderScreen
        key={screen.entry.hash}
        entry={screen.entry}
        onExit={home}
      />
    );
  }
  return (
    <HomeScreen
      onOpen={(entry) => setScreen({ kind: "reader", entry })}
      onBench={BenchScreen ? () => setScreen({ kind: "bench" }) : undefined}
    />
  );
}
