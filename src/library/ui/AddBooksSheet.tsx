import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function AddBooksSheet({
  leaving,
  onClose,
  onAddFolder,
  onAddFile,
  onOnline,
}: {
  leaving: boolean;
  onClose: () => void;
  onAddFolder: () => void;
  onAddFile: () => void;
  onOnline?: () => void;
}) {
  return (
    <Sheet title="Add books" onClose={onClose} leaving={leaving}>
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onAddFile();
        }}
      >
        <Icon name="file" size={24} />
        <span>Add a book</span>
      </button>
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onAddFolder();
        }}
      >
        <Icon name="folder" size={24} />
        <span>Add a folder</span>
      </button>
      {onOnline && (
        <button
          className="sheet-option"
          onClick={() => {
            onClose();
            onOnline();
          }}
        >
          <Icon name="globe" size={24} />
          <span>Online library</span>
        </button>
      )}
    </Sheet>
  );
}
