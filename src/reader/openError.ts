/** The reader's text for a book that failed to open. Android's permission
 *  error means the file's grant is gone (a book opened before 0.5.0 with
 *  "Open a file" kept it only until a restart); picking it again restores it. */
export function openErrorText(message: string): string {
  return message.includes("Permission Denial")
    ? "ReadMax can no longer read this file. Open it again with Add books, then Open a file."
    : message;
}
