// What a tap on a book of a tier list opens: its row, its place in the row,
// and the book itself. It needs no dragging, so it also serves the keyboard
// and screen readers.
import type { BookEntry } from "../library/books";
import { Icon } from "../ui/Icon";
import { Sheet } from "../ui/Sheet";
import { tierColour } from "./colours";
import { moveTarget, type Board, type Shown } from "./tiers";

export function TierBookSheet({
  book,
  board,
  leaving,
  onPlace,
  onOpen,
  onRemove,
  onClose,
}: {
  book: Shown;
  board: Board;
  leaving: boolean;
  /** `before`: the book to stand in front of; null for the end of the row. */
  onPlace: (row: number | null, before: string | null) => void;
  onOpen: (book: BookEntry) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const row = board.rows.find((r) => r.id === book.row) ?? null;
  const beside = row?.books ?? board.unranked;
  const { entry } = book;

  function rank(to: number | null) {
    onClose();
    if (to !== (row?.id ?? null)) onPlace(to, null);
  }

  const step = (label: string, by: -1 | 1) => {
    const before = moveTarget(beside, book.hash, by);
    return (
      <button
        disabled={before === undefined}
        onClick={() => before !== undefined && onPlace(row?.id ?? null, before)}
      >
        {label}
      </button>
    );
  };

  return (
    <Sheet title={book.title} onClose={onClose} leaving={leaving}>
      <div className="tier-pick" role="group" aria-label="Row">
        {board.rows.map((r) => (
          <button
            key={r.id}
            className="tier-pick-row"
            style={tierColour(r.colour)}
            aria-pressed={r === row}
            onClick={() => rank(r.id)}
          >
            {r.name}
          </button>
        ))}
        <button aria-pressed={row === null} onClick={() => rank(null)}>
          Not ranked
        </button>
      </div>
      <div className="tier-steps">
        {step("Earlier in the row", -1)}
        {step("Later in the row", 1)}
      </div>
      {entry ? (
        <button
          className="sheet-option"
          onClick={() => {
            onClose();
            onOpen(entry);
          }}
        >
          <Icon name="books" size={24} />
          <span>Open book</span>
        </button>
      ) : (
        <p className="hint">This book is not in your library.</p>
      )}
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onRemove();
        }}
      >
        <Icon name="close" size={24} />
        <span>Remove from this list</span>
      </button>
    </Sheet>
  );
}
