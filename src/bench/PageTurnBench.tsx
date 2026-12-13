// Opens the fixed benchmark EPUB, turns pages, reports timings.
// Logs one BENCH_RESULT line with the full report.
import { useEffect, useRef, useState } from "react";
import type { FoliateView } from "../reader/engine/foliate";
import { ReaderView } from "../reader/ui/ReaderView";
import benchEpubUrl from "./fixtures/bench.epub?url";
import { logFailure, logResult } from "../util/log";
import { measureFrameInterval, measurePageTurns, nextPaint } from "./pageTurns";
import { buildReport, collectEnvironment, type BenchReport } from "./report";
import { SummaryTable } from "./SummaryTable";
import { CopyReport } from "./CopyReport";

const TURNS = 200;

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "turning"; done: number }
  | { kind: "done"; report: BenchReport }
  | { kind: "failed"; message: string };

export function PageTurnBench({ autorun }: { autorun: boolean }) {
  const [runId, setRunId] = useState(autorun ? 1 : 0);
  const [phase, setPhase] = useState<Phase>(
    autorun ? { kind: "loading" } : { kind: "idle" },
  );
  const [book, setBook] = useState<File | null>(null);
  const openStart = useRef(0);
  const openMs = useRef<number | null>(null);

  useEffect(() => {
    if (runId === 0) return;
    let cancelled = false;
    (async () => {
      const response = await fetch(benchEpubUrl);
      if (!response.ok)
        throw new Error(`Fixture fetch failed: ${response.status}`);
      const blob = await response.blob();
      if (cancelled) return;
      openMs.current = null;
      openStart.current = performance.now();
      setBook(new File([blob], "bench.epub", { type: "application/epub+zip" }));
    })().catch((error: unknown) => fail(error));
    return () => {
      cancelled = true;
    };
  }, [runId]);

  function fail(error: unknown) {
    setPhase({ kind: "failed", message: logFailure("BENCH_FAILED", error) });
  }

  async function handleFirstRelocate() {
    if (openMs.current !== null) return;
    openMs.current = -1; // Claimed: later relocates are page turns.
    await nextPaint();
    openMs.current = performance.now() - openStart.current;
  }

  async function handleReady(view: FoliateView) {
    try {
      setPhase({ kind: "turning", done: 0 });
      const samples = await measurePageTurns(view, TURNS, (done) =>
        setPhase({ kind: "turning", done }),
      );
      const report = buildReport(
        openMs.current ?? -1,
        samples,
        collectEnvironment(await measureFrameInterval()),
      );
      logResult("BENCH_RESULT", report);
      setPhase({ kind: "done", report });
    } catch (error) {
      fail(error);
    }
  }

  function startRun() {
    setBook(null);
    setPhase({ kind: "loading" });
    setRunId((id) => id + 1);
  }

  const busy = phase.kind === "loading" || phase.kind === "turning";
  return (
    <>
      <div className="bench-bar">
        <button onClick={startRun} disabled={busy}>
          Run page-turn benchmark
        </button>
        <PhaseStatus phase={phase} />
      </div>
      {phase.kind === "done" && (
        <>
          <ResultTable report={phase.report} />
          <CopyReport report={phase.report} />
        </>
      )}
      <div className="bench-reader">
        {book && (
          <ReaderView
            key={runId}
            book={book}
            onRelocate={handleFirstRelocate}
            onReady={handleReady}
            onError={fail}
          />
        )}
      </div>
    </>
  );
}

function PhaseStatus({ phase }: { phase: Phase }) {
  switch (phase.kind) {
    case "idle":
      return <span>Turns {TURNS} pages of a fixed 120,000-word book.</span>;
    case "loading":
      return <span>Opening book...</span>;
    case "turning":
      return (
        <span>
          Turning pages: {phase.done} / {TURNS}
        </span>
      );
    case "done":
      return <span>Done.</span>;
    case "failed":
      return <span className="bench-error">Failed: {phase.message}</span>;
  }
}

function ResultTable({ report }: { report: BenchReport }) {
  const { viewport, devicePixelRatio, frameMs } = report.environment;
  const { layout, paint } = report.turns;
  return (
    <SummaryTable
      caption={`Open: ${report.openMs.toFixed(1)} ms. Viewport ${viewport.width} x ${viewport.height}, DPR ${devicePixelRatio}, frame ${frameMs.toFixed(1)} ms.`}
      heading="Page turns (ms)"
      rows={[
        ["Layout, all", layout.all],
        ["Layout, new chapter", layout.sectionChange],
        ["Paint, all", paint.all],
        ["Paint, new chapter", paint.sectionChange],
      ]}
    />
  );
}
