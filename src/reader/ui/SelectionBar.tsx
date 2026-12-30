// Shown while text is selected in the book: Define for a word or a short
// phrase, Search Google for any selection. Search inside the book is a
// different feature (src/reader/find).
import { Icon } from "../../ui/Icon";
import { hasGoogleSheet, searchInBrowser } from "../google/api";
import { logFailure } from "../../util/log";
import "./SelectionBar.css";
import { can } from "../../platform/abilities";

export interface BookSelection {
  /** The selection on one line, for Search Google. */
  text: string;
  /** A word or short phrase the dictionary may know, or null. */
  word: string | null;
}

export function SelectionBar({
  selection,
  onDefine,
  onGoogle,
  onDone,
  onError,
}: {
  selection: BookSelection;
  onDefine: (word: string) => void;
  /** Windows: show Google in Readmax's own sheet. */
  onGoogle: (text: string) => void;
  /** The bar has done its job: clear the selection. */
  onDone: () => void;
  onError: (message: string) => void;
}) {
  const { text, word } = selection;
  function search() {
    if (hasGoogleSheet()) return onGoogle(text);
    // First: Android pauses this page under Google's sheet, and selection
    // handles left there would take the tap that closes it.
    onDone();
    // Rust builds the Google link and opens it (web_search.rs); on the web
    // src/web/backend.ts opens it.
    searchInBrowser(text).catch((e: unknown) =>
      onError(`Could not open the search: ${logFailure("SEARCH_FAILED", e)}`),
    );
  }
  return (
    <div className="selection-bar" role="toolbar" aria-label="Selected text">
      {word && can.words && (
        <button onClick={() => onDefine(word)}>
          Define <b>{word}</b>
        </button>
      )}
      <button onClick={search}>
        <Icon name="search" size={20} />
        Search Google
      </button>
    </div>
  );
}
