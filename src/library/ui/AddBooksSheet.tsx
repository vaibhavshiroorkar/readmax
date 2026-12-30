import { Icon } from "../../ui/Icon";
import { Sheet } from "../../ui/Sheet";

export function AddBooksSheet({
  leaving,
  onClose,
  onAddFolder,
  onAddFile,
  onNewGroup,
  onOnline,
  onFromLibrary,
  fromLibraryGroups = false,
}: {
  leaving: boolean;
  onClose: () => void;
  /** Absent in a browser, which has no folders. */
  onAddFolder?: () => void;
  onAddFile: () => void;
  /** In the library and inside a group: makes a group at that level. */
  onNewGroup?: () => void;
  onOnline?: () => void;
  /** In a place or a group: books from the library. */
  onFromLibrary?: () => void;
  /** At a place's top level, library groups can be copied in too. */
  fromLibraryGroups?: boolean;
}) {
  return (
    <Sheet title="Add books" onClose={onClose} leaving={leaving}>
      {onFromLibrary && (
        <button
          className="sheet-option"
          onClick={() => {
            onClose();
            onFromLibrary();
          }}
        >
          <Icon name="books" size={24} />
          <span>
            From your library
            <small>
              {fromLibraryGroups
                ? "Groups and books you already have"
                : "Books you already have"}
            </small>
          </span>
        </button>
      )}
      <button
        className="sheet-option"
        onClick={() => {
          onClose();
          onAddFile();
        }}
      >
        <Icon name="file" size={24} />
        <span>
          Add books
          <small>Pick one or several files</small>
        </span>
      </button>
      {onAddFolder && (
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
      )}
      {onNewGroup && (
        <button
          className="sheet-option"
          onClick={() => {
            onClose();
            onNewGroup();
          }}
        >
          <Icon name="shelf" size={24} />
          <span>New group</span>
        </button>
      )}
      {onOnline && (
        <button
          className="sheet-option"
          onClick={() => {
            onClose();
            onOnline();
          }}
        >
          <Icon name="globe" size={24} />
          <span>Catalogs</span>
        </button>
      )}
    </Sheet>
  );
}
