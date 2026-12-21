import { Sheet } from "../../ui/Sheet";
import "./FootnoteSheet.css";

/** A book's note shown over the page, so reading it does not lose the
 *  place. "Go to note" opens the note where the book keeps it. */
export function FootnoteSheet({
  text,
  fontSize,
  lineHeight,
  leaving,
  onGo,
  onClose,
}: {
  text: string;
  /** The reader's text size, in percent, and line height. */
  fontSize: number;
  lineHeight: number;
  leaving?: boolean;
  onGo: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Footnote" leaving={leaving} onClose={onClose}>
      <div
        className="footnote-text"
        dir="auto"
        style={{ fontSize: `${fontSize}%`, lineHeight }}
      >
        {text}
      </div>
      <div className="sheet-actions">
        <button className="footnote-go" onClick={onGo}>
          Go to note
        </button>
      </div>
    </Sheet>
  );
}
