// Account: what stayed apart when this device joined the account
// (sync/keptOut.ts), with a button that joins it after all.
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useReducer, useState } from "react";
import { bookSyncNow } from "../sync/books/bookSync";
import { joinKept, readKeptOut, type Side } from "../sync/keptOut";
import { syncNow } from "../sync/sync";
import { useSyncStatus } from "../sync/useSync";
import { logFailure } from "../util/log";
import { count } from "./LibraryChoice";
import { Section } from "./Section";

/** What to say about one side; null when nothing worth a line is apart. */
function line(side: Side, books: number, where: string): string | null {
  if (books)
    return `${count(books, "book")} ${books === 1 ? "is" : "are"} ${where}.`;
  const groups = side.keys.some((key) => key.startsWith("group."));
  return groups || side.places.length
    ? `Some groups or places are ${where}.`
    : null;
}

export function KeptApart() {
  // Read on every render: a sync lets go of what both sides have by now.
  const { lastSynced } = useSyncStatus();
  const [, reread] = useReducer((n: number) => n + 1, 0);
  const kept = readKeptOut(localStorage);
  const [local, setLocal] = useState<Set<string> | null>(null);
  const some = kept.here.books.length > 0;

  useEffect(() => {
    if (!some) return;
    let live = true;
    invoke<{ books: { hash: string }[] }>("book_sync_library").then(
      (lib) => live && setLocal(new Set(lib.books.map((b) => b.hash))),
      (e: unknown) => logFailure("ACCOUNT books kept here", e),
    );
    return () => {
      live = false;
    };
  }, [some, lastSynced]);

  function join(side: "here" | "there") {
    joinKept(localStorage, side);
    reread();
    void syncNow();
    void bookSyncNow();
  }

  if (some && !local) return null;
  const here = kept.here.books.filter((hash) => local?.has(hash)).length;
  const there = kept.there.books.length;
  const them = (n: number) => (n === 1 ? "it" : "them");
  const rows = [
    {
      side: "here" as const,
      text: line(kept.here, here, "only on this device"),
      button: `Add ${them(here)} to the account`,
    },
    {
      side: "there" as const,
      text: line(kept.there, there, "only in the account"),
      button: `Bring ${them(there)} here`,
    },
  ].filter((r) => r.text);
  if (!rows.length) return null;
  return (
    <Section title="Not synced">
      {rows.map((r) => (
        <div key={r.side} className="settings-item">
          <p>{r.text}</p>
          <button className="settings-link" onClick={() => join(r.side)}>
            {r.button}
          </button>
        </div>
      ))}
    </Section>
  );
}
