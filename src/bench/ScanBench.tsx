// Times two ways of walking a user-picked folder tree on Android.
// Logs one SCAN_RESULT line with the full report.
import { useState } from "react";
import { pickFolder } from "../library/folders";
import { logFailure, logResult } from "../util/log";
import { buildScanReport, measureScans, type ScanReport } from "./scan";
import { SummaryTable } from "./SummaryTable";
import { CopyReport } from "./CopyReport";

const ROUNDS = 3;

type Phase =
  | { kind: "idle" }
  | { kind: "picking" }
  | { kind: "scanning"; done: number }
  | { kind: "done"; report: ScanReport }
  | { kind: "failed"; message: string };

export function ScanBench() {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  async function run() {
    try {
      setPhase({ kind: "picking" });
      const { uri } = await pickFolder();
      if (uri === null) {
        setPhase({ kind: "idle" });
        return;
      }
      setPhase({ kind: "scanning", done: 0 });
      let done = 0;
      const runs = await measureScans(uri, ROUNDS, () =>
        setPhase({ kind: "scanning", done: ++done }),
      );
      const report = buildScanReport(runs);
      logResult("SCAN_RESULT", report);
      setPhase({ kind: "done", report });
    } catch (error) {
      setPhase({ kind: "failed", message: logFailure("SCAN_FAILED", error) });
    }
  }

  const busy = phase.kind === "picking" || phase.kind === "scanning";
  return (
    <>
      <div className="bench-bar">
        <button onClick={run} disabled={busy}>
          Pick folder and time scans
        </button>
        <PhaseStatus phase={phase} />
      </div>
      {phase.kind === "done" && (
        <>
          <ResultTable report={phase.report} />
          <CopyReport
            report={{ ...phase.report, userAgent: navigator.userAgent }}
          />
        </>
      )}
    </>
  );
}

function PhaseStatus({ phase }: { phase: Phase }) {
  switch (phase.kind) {
    case "idle":
      return (
        <span>
          Android only. Walks the folder {ROUNDS} times with each method.
        </span>
      );
    case "picking":
      return <span>Waiting for a folder...</span>;
    case "scanning":
      return (
        <span>
          Scanning: {phase.done} / {ROUNDS * 2}
        </span>
      );
    case "done":
      return <span>Done.</span>;
    case "failed":
      return <span className="bench-error">Failed: {phase.message}</span>;
  }
}

function ResultTable({ report }: { report: ScanReport }) {
  const first = report.runs[0];
  return (
    <SummaryTable
      caption={`${first?.files ?? 0} files in ${first?.folders ?? 0} folders.`}
      heading="Folder walk (ms)"
      rows={[
        ["DocumentFile", report.byMethod.documentFile],
        ["DocumentsContract", report.byMethod.documentsContract],
      ]}
    />
  );
}
