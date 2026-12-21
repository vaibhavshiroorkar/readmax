// Shown while text is selected in the book: Define for a word or a short
// phrase, Search for any selection.
import { invoke } from "@tauri-apps/api/core";
import { Icon } from "../../ui/Icon";
import { logFailure } from "../../util/log";
import "./SelectionBar.css";

export interface BookSelection {
  /** The selection on one line, for Search. */
  text: string;
  /** A word or short phrase the dictionary may know, or null. */
  word: string | null;
}

export function SelectionBar({
  selection,
  onDefine,
  onDone,
  onError,
}: {
  selection: BookSelection;
  onDefine: (word: string) => void;
  /** The bar has done its job: clear the selection. */
  onDone: () => void;
  onError: (message: string) => void;
}) {
  const { text, word } = selection;
  function search() {
    // Rust builds the Google link and opens it (web_search.rs); on the web
    // src/web/backend.ts opens it.
    invoke("search_web", { text }).then(onDone, (e: unknown) =>
      onError(`Could not open the search: ${logFailure("SEARCH_FAILED", e)}`),
    );
  }
  return (
    <div className="selection-bar" role="toolbar" aria-label="Selected text">
      {word && !__WEB__ && (
        <button onClick={() => onDefine(word)}>
          Define <b>{word}</b>
        </button>
      )}
      <button onClick={search} aria-label="Search Google">
        <Icon name="search" size={20} />
        Search
      </button>
    </div>
  );
}
