// Typed calls into the Rust `library` plugin (src-tauri/plugins/library).
import { invoke } from "@tauri-apps/api/core";

/** How Android walks a folder tree. Both exist to compare their speed (M1). */
export type ListMethod = "documentFile" | "documentsContract";

export interface PickedFolder {
  /** On Android, a content:// tree URI the app keeps read access to. Null when cancelled. */
  uri: string | null;
}

export interface TreeListing {
  files: number;
  folders: number;
  /** Walk time measured on the device, without IPC overhead. */
  elapsedMs: number;
}

export function pickFolder(): Promise<PickedFolder> {
  return invoke<PickedFolder>("plugin:library|pick_folder");
}

export function listTree(
  uri: string,
  method: ListMethod,
): Promise<TreeListing> {
  return invoke<TreeListing>("plugin:library|list_tree", {
    args: { uri, method },
  });
}
