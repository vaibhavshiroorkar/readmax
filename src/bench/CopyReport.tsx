// Gets a full report off a phone with no USB cable: copy it, or select the
// text below if the WebView refuses clipboard access.
import { useState } from "react";

type Status =
  { kind: "idle" } | { kind: "copied" } | { kind: "failed"; message: string };

export function CopyReport({ report }: { report: unknown }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const text = JSON.stringify(report, null, 1);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus({ kind: "copied" });
    } catch (error) {
      setStatus({ kind: "failed", message: String(error) });
    }
  }

  return (
    <div className="bench-copy">
      <div className="bench-bar">
        <button onClick={copy}>Copy results</button>
        {status.kind === "copied" && (
          <span>Copied. Paste it into the chat.</span>
        )}
        {status.kind === "failed" && (
          <span className="bench-error">
            Copy failed: {status.message}. Select the text below and copy it.
          </span>
        )}
      </div>
      <textarea
        className="bench-json"
        readOnly
        value={text}
        aria-label="Full results"
        onFocus={(e) => e.currentTarget.select()}
      />
    </div>
  );
}
