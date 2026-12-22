// Android: the list of books a system job uploads with Readmax closed
// (UploadJob.kt, docs/superpowers/specs/2026-12-22-waiting-books-design.md).
// Each book sync replaces the whole list, so the job never plans anything.
import { invoke } from "@tauri-apps/api/core";
import { accountInUse } from "../../account/google";
import { isAndroid } from "../../ui/platform";

async function set(request: object | null) {
  if (isAndroid) await invoke("book_sync_queue", { request });
}

async function send(request: object | null) {
  try {
    await set(request);
  } catch (e) {
    // The open app still uploads by itself.
    console.warn("BOOKSYNC could not set the background uploads:", e);
  }
}

export function queueUploads(
  folder: string,
  hashes: string[],
  mobileData: boolean,
): Promise<void> {
  const account = accountInUse();
  return send(hashes.length ? { account, folder, mobileData, hashes } : null);
}

/** Before the account changes. Rejects when the job could not be stopped: it
 *  must not go on uploading then, with Readmax closed or after a restart. */
export function stopUploads(): Promise<void> {
  return set(null);
}

/** When the choice to sync books changes. */
export function clearUploads(): Promise<void> {
  return send(null);
}
