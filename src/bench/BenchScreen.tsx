// Benchmark screen, included only in dev and VITE_BENCH=1 builds (see App.tsx).
import { useState } from "react";
import { BENCH_AUTORUN } from "./flags";
import { PageTurnBench } from "./PageTurnBench";
import { ScanBench } from "./ScanBench";
import "./BenchScreen.css";

type Tab = "pageTurns" | "scan";

export default function BenchScreen({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>("pageTurns");

  return (
    <div className="bench">
      <nav className="bench-bar">
        <button onClick={onExit}>Back</button>
        <button
          aria-pressed={tab === "pageTurns"}
          onClick={() => setTab("pageTurns")}
        >
          Page turns
        </button>
        <button aria-pressed={tab === "scan"} onClick={() => setTab("scan")}>
          Folder scan
        </button>
      </nav>
      {tab === "pageTurns" ? (
        <PageTurnBench autorun={BENCH_AUTORUN} />
      ) : (
        <ScanBench />
      )}
    </div>
  );
}
