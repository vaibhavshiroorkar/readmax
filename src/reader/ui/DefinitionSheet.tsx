// The meaning of a word selected in the book, from the offline dictionary
// (Open English WordNet, embedded in the app: src-tauri/src/dictionary).
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Sheet } from "../../ui/Sheet";
import { logFailure } from "../../util/log";
import "./DefinitionSheet.css";

interface Sense {
  definition: string;
  example: string | null;
}
interface Entry {
  lemma: string;
  pos: string;
  senses: Sense[];
}
interface Definition {
  word: string;
  entries: Entry[];
}

type Lookup =
  | { kind: "loading"; slow: boolean }
  | { kind: "done"; definition: Definition | null }
  | { kind: "failed"; message: string };

/** Senses shown before "Show all": "run" has 41 as a verb. */
const FIRST_SENSES = 3;
/** The sheet waits this long for the meaning, so it does not grow after it
 *  lands; past it, the first lookup is building the index, and it says so. */
const SLOW_MS = 400;

export function DefinitionSheet({
  word,
  onClose,
  leaving,
}: {
  word: string;
  onClose: () => void;
  leaving?: boolean;
}) {
  const [lookup, setLookup] = useState<Lookup>({
    kind: "loading",
    slow: false,
  });

  useEffect(() => {
    let live = true;
    const slow = setTimeout(
      () =>
        live &&
        setLookup((l) =>
          l.kind === "loading" ? { kind: "loading", slow: true } : l,
        ),
      SLOW_MS,
    );
    invoke<Definition | null>("define_word", { word }).then(
      (definition) => live && setLookup({ kind: "done", definition }),
      (e: unknown) =>
        live &&
        setLookup({ kind: "failed", message: logFailure("DEFINE failed", e) }),
    );
    return () => {
      live = false;
      clearTimeout(slow);
    };
  }, [word]);

  const title =
    lookup.kind === "done" && lookup.definition ? lookup.definition.word : word;
  return (
    <Sheet
      title={title}
      onClose={onClose}
      leaving={leaving}
      waiting={lookup.kind === "loading" && !lookup.slow}
    >
      <Body lookup={lookup} word={word} />
      <p className="define-credit">
        From Open English WordNet 2026, CC BY 4.0.
      </p>
    </Sheet>
  );
}

function Body({ lookup, word }: { lookup: Lookup; word: string }) {
  switch (lookup.kind) {
    case "loading":
      return (
        <p className="sheet-empty" role="status">
          {lookup.slow
            ? "Preparing the dictionary. This happens once."
            : "Looking it up..."}
        </p>
      );
    case "failed":
      return (
        <p className="sheet-empty" role="alert">
          {lookup.message}
        </p>
      );
    case "done":
      if (!lookup.definition || lookup.definition.entries.length === 0)
        return (
          <p className="sheet-empty">
            {`"${lookup.definition?.word ?? word}" is not in the offline dictionary.`}
          </p>
        );
      return (
        <div className="define-entries">
          {lookup.definition.entries.map((entry) => (
            <EntryView
              key={`${entry.lemma}-${entry.pos}`}
              entry={entry}
              showLemma={
                entry.lemma.toLowerCase() !==
                lookup.definition!.word.toLowerCase()
              }
            />
          ))}
        </div>
      );
  }
}

function EntryView({ entry, showLemma }: { entry: Entry; showLemma: boolean }) {
  const [all, setAll] = useState(false);
  const senses = all ? entry.senses : entry.senses.slice(0, FIRST_SENSES);
  return (
    <section className="define-entry">
      <h3 className="define-head">
        {showLemma && <span className="define-lemma">{entry.lemma}</span>}
        <span className="define-pos">{entry.pos}</span>
      </h3>
      <ol className="define-senses">
        {senses.map((s, i) => (
          <li key={i}>
            {s.definition}
            {s.example && <span className="define-example">{s.example}</span>}
          </li>
        ))}
      </ol>
      {!all && entry.senses.length > FIRST_SENSES && (
        <button className="define-more" onClick={() => setAll(true)}>
          Show all {entry.senses.length} meanings
        </button>
      )}
    </section>
  );
}
