// "Add books": a folder Readmax watches, one file opened now, or free books
// from the online library.
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function AddBooksSheet({
  leaving,
  onClose,
  onAddFolder,
  onOpenFile,
  onOnline,
}: {
  leaving: boolean;
  onClose: () => void;
  onAddFolder: () => void;
  onOpenFile: () => void;
  onOnline: () => void;
}) {
  return (
    <Sheet title="Add books" onClose={onClose} leaving={leaving}>
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onAddFolder();
        }}
      >
        <Icon name="folder" size={24} />
        <span>
          Add a folder
          <small>Readmax watches it and picks up new books.</small>
        </span>
      </button>
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onOpenFile();
        }}
      >
        <Icon name="file" size={24} />
        <span>
          Open a file
          <small>One book, opened now.</small>
        </span>
      </button>
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onOnline();
        }}
      >
        <Icon name="globe" size={24} />
        <span>
          Find books online
          <small>Free books, saved into a library folder.</small>
        </span>
      </button>
    </Sheet>
  );
}
