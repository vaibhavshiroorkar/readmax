import { useEffect, useRef } from "react";
import { FORMAT_NAMES } from "../formats";
import {
  describeReason,
  displayPath,
  formatCounts,
  type Preview,
} from "../library";

/** What adding a folder will import and skip, before anything is read. */
export function ImportDialog({
  preview,
  onConfirm,
  onCancel,
}: {
  preview: Preview;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  const total = Object.values(preview.byFormat).reduce((a, b) => a + b, 0);

  return (
    <dialog
      ref={ref}
      className="import"
      onCancel={onCancel}
      aria-labelledby="import-title"
    >
      <h2 id="import-title">Add this folder?</h2>
      <p className="import-path">{displayPath(preview.path)}</p>
      {total > 0 ? (
        <p className="import-found">
          {total} {total === 1 ? "book" : "books"}:{" "}
          {formatCounts(preview.byFormat)}
        </p>
      ) : (
        <p className="import-found">
          No {FORMAT_NAMES} files here after the rules below.
        </p>
      )}

      {preview.skipped.length > 0 && (
        <section>
          <h3>Left out</h3>
          <ul className="import-skips">
            {preview.skipped.map((g, i) => (
              <li key={i}>
                <span className="import-reason">
                  {describeReason(g.reason, preview.path)}: {g.count}
                </span>
                <span className="import-examples">{g.examples.join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {preview.minPdfPages > 0 && (preview.byFormat.pdf ?? 0) > 0 && (
        <p className="import-note">
          PDFs under {preview.minPdfPages} pages are also left out. That check
          reads each PDF, so it happens during the import.
        </p>
      )}
      {preview.warnings.length > 0 && (
        <p className="import-note">
          Could not read {preview.warnings.length} item(s):{" "}
          {preview.warnings.slice(0, 2).join("; ")}
        </p>
      )}
      <p className="import-note">
        Change what is left out in Settings, Folders.
      </p>

      <div className="import-actions">
        <button className="primary" onClick={onConfirm} disabled={total === 0}>
          Add folder and import
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </dialog>
  );
}
