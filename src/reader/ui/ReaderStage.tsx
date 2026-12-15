// The book's area of the reading screen: a quiet wait while the book opens,
// then the page, faded in once it is laid out at its start point.
import { useState, type RefObject } from "react";
import type { FoliateView } from "../engine/foliate";
import { isTapForReader } from "../engine/taps";
import { ReaderView, type ReaderViewProps } from "./ReaderView";
import type { Load } from "./useBookFile";

type StageProps = Omit<ReaderViewProps, "book" | "initialLocation"> & {
  load: Load;
  stageRef: RefObject<HTMLDivElement | null>;
  onTap: (clientX: number) => void;
};

export function ReaderStage({ load, stageRef, onTap, ...view }: StageProps) {
  // Shown at once, the page area went blank and then the text popped in.
  const [pageShown, setPageShown] = useState(false);
  function handleReady(opened: FoliateView) {
    setPageShown(true);
    view.onReady?.(opened);
  }
  return (
    <div
      className={pageShown ? "reader-stage" : "reader-stage opening"}
      ref={stageRef}
      onClick={(e) => isTapForReader(e.nativeEvent) && onTap(e.clientX)}
    >
      {load.kind === "ready" && (
        <ReaderView
          {...view}
          book={load.file}
          initialLocation={load.start}
          onReady={handleReady}
        />
      )}
      {!pageShown && (
        <p className="reader-message reader-opening">Opening...</p>
      )}
    </div>
  );
}
