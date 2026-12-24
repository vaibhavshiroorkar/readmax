// Text selected in the book, offered by the selection bar, and the word the
// definition sheet shows.
import { useRef, useState } from "react";
import { textToSearch, wordToDefine } from "../text/selection";
import type { BookSelection } from "./SelectionBar";

export function useTextSelection(on: {
  /** Text was selected: the selection bar takes the bottom bar's place. */
  selected: () => void;
  /** Define was tapped: `defining` holds the word. */
  define: () => void;
}) {
  const [selected, setSelected] = useState<BookSelection | null>(null);
  const [defining, setDefining] = useState<string | null>(null);
  const selectionDoc = useRef<Document | null>(null);
  const selectTimer = useRef<number | undefined>(undefined);

  // Selections change many times while a finger drags the handles; read
  // the final one.
  function handleSelection(doc: Document) {
    window.clearTimeout(selectTimer.current);
    selectTimer.current = window.setTimeout(() => {
      const raw = doc.getSelection()?.toString() ?? "";
      const text = textToSearch(raw);
      selectionDoc.current = text ? doc : null;
      setSelected(text ? { text, word: wordToDefine(raw) } : null);
      if (text) on.selected();
    }, 250);
  }

  function clearSelection() {
    selectionDoc.current?.getSelection()?.removeAllRanges();
    setSelected(null);
  }

  function define(word: string) {
    setDefining(word);
    clearSelection();
    on.define();
  }

  return { selected, defining, handleSelection, clearSelection, define };
}
