// Typed calls into the Rust mark commands (src-tauri/src/marks.rs).
import { invoke } from "@tauri-apps/api/core";
import type { Mark } from "./marks";

/** A book's marks, without the removed ones. */
export function bookMarks(hash: string): Promise<Mark[]> {
  return invoke("book_marks", { hash });
}

/** Stores each mark that is newer than the copy here. Returns the books
 *  whose marks changed. */
export function saveMarks(marks: Mark[]): Promise<string[]> {
  return invoke("save_marks", { marks });
}

/** Every mark, removed ones included, and the books in the library. */
export function marksState(): Promise<{ marks: Mark[]; books: string[] }> {
  return invoke("sync_marks_state");
}

export function forgetDeletedMarks(): Promise<void> {
  return invoke("sync_forget_deleted_marks");
}

/** What sync announces when another device changed a book's marks. */
export const marksSignal = (hash: string) => `marks.${hash}`;
