import { lazy, Suspense, useState } from "react";
import { BENCH_AUTORUN } from "./bench/flags";
import "./App.css";

// __BENCH_ENABLED__ is a compile-time constant (vite.config.ts). When it is false,
// the bundler drops this import along with the benchmark book.
const BenchScreen = __BENCH_ENABLED__
  ? lazy(() => import("./bench/BenchScreen"))
  : null;

type Screen = "home" | "bench";

export default function App() {
  const [screen, setScreen] = useState<Screen>(
    BenchScreen && BENCH_AUTORUN ? "bench" : "home",
  );

  if (screen === "bench" && BenchScreen) {
    return (
      <Suspense fallback={null}>
        <BenchScreen onExit={() => setScreen("home")} />
      </Suspense>
    );
  }

  return (
    <main className="shell">
      <h1>ReadMax</h1>
      <p className="hint">Your library is empty.</p>
      {BenchScreen && (
        <button className="dev-link" onClick={() => setScreen("bench")}>
          Benchmarks (dev)
        </button>
      )}
    </main>
  );
}
