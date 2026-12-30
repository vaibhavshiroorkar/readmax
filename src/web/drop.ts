// Book files dropped on the page. Sends the events the Windows app sends
// (src-tauri/src/books/drop.rs), so the library says the same.
import { BOOK_FORMATS } from "../library/formats";
import type { Dropped } from "../library/ui/useFileDrop";
import { logFailure } from "../util/log";
import { addBooks } from "./answers";
import { emit } from "./tauri-event";

const isBook = (name: string) =>
  BOOK_FORMATS.includes(name.split(".").pop()?.toLowerCase() ?? "");

/** Dragged text and pictures of the page itself are not files. */
const hasFiles = (e: DragEvent) =>
  e.dataTransfer?.types.includes("Files") ?? false;

const hover = (books: number | null) => emit("files:hover", { books });

async function dropped(files: File[]) {
  const out: Dropped = {
    added: [],
    already: [],
    failed: [],
    copied: [],
    skipped: files.filter((f) => !isBook(f.name)).map((f) => f.name),
  };
  try {
    Object.assign(out, await addBooks(files.filter((f) => isBook(f.name))));
  } catch (e) {
    out.failed = [logFailure("DROP_FAILED", e)];
  }
  emit("files:dropped", out);
}

/** Listens until the function it returns is called. */
export function acceptDrops(): () => void {
  const over = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    // Names stay secret until the drop, so this counts every file.
    hover([...e.dataTransfer!.items].filter((i) => i.kind === "file").length);
  };
  const leave = (e: DragEvent) => {
    // Null: the pointer left the window, not one element for another.
    if (e.relatedTarget === null) hover(null);
  };
  const drop = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    hover(null);
    void dropped([...e.dataTransfer!.files]);
  };
  window.addEventListener("dragover", over);
  window.addEventListener("dragleave", leave);
  window.addEventListener("drop", drop);
  return () => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("dragleave", leave);
    window.removeEventListener("drop", drop);
  };
}
