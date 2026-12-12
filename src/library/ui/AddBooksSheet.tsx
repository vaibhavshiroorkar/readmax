// "Add books": a folder Readmax watches, or one file opened now.
import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function AddBooksSheet({
  leaving,
  onClose,
  onAddFolder,
  onOpenFile,
}: {
  leaving: boolean;
  onClose: () => void;
  onAddFolder: () => void;
  onOpenFile: () => void;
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
    </Sheet>
  );
}
