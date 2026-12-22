import type { BookEntry } from "../library/books";
import type { Download } from "./feed";

export type Saving =
  | { kind: "progress"; percent: number | null }
  | { kind: "saved"; name: string }
  | { kind: "already"; book: BookEntry }
  | { kind: "failed"; message: string; readOnly?: boolean };

export function DownloadButton({
  download,
  state,
  disabled,
  onSave,
  onOpen,
}: {
  download: Download;
  state: Saving | undefined;
  disabled: boolean;
  onSave: () => void;
  onOpen: (book: BookEntry) => void;
}) {
  if (state?.kind === "progress")
    return (
      <span className="catalog-status" role="status">
        Saving {download.label}
        {state.percent !== null ? `: ${state.percent}%` : "..."}
      </span>
    );
  if (state?.kind === "saved")
    return (
      <span className="catalog-status catalog-saved" role="status">
        Saved as {state.name}
      </span>
    );
  if (state?.kind === "already")
    return (
      <>
        <span className="catalog-status catalog-saved" role="status">
          Already in your library
        </span>
        <button onClick={() => onOpen(state.book)}>Open</button>
      </>
    );
  return (
    <>
      <button disabled={disabled} onClick={onSave}>
        {state?.kind !== "failed"
          ? download.label
          : state.readOnly
            ? "Allow downloads"
            : `Retry ${download.label}`}
      </button>
      {state?.kind === "failed" && (
        <span className="catalog-error" role="alert">
          {state.message}
        </span>
      )}
    </>
  );
}
