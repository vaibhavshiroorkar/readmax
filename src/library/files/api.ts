// My files commands (src-tauri/src/library/my_files/commands.rs). Ids are
// the ones a listing gave; Rust checks each is inside the library folder.
import { invoke } from "@tauri-apps/api/core";
import type { Added, FileItem, Outcome } from "./model";

export interface Location {
  folderId: number;
  path: string;
  books: number;
  bytes: number;
  main: boolean;
}

export interface Locations {
  folders: Location[];
  /** Books added from outside any folder. */
  elsewhere: number;
}

export const locations = () => invoke<Locations>("files_locations");

/** `folderId` null: books from outside any folder. */
export const listFolder = (folderId: number | null, dir: string | null) =>
  invoke<FileItem[]>("files_list", { folderId, dir });

export const newFolder = (folderId: number, dir: string, name: string) =>
  invoke<string>("files_new_folder", { args: { folderId, dir, name } });

export const renameItem = (
  folderId: number,
  dir: string,
  id: string,
  name: string,
) => invoke<string>("files_rename", { args: { folderId, dir, id, name } });

export const moveItems = (args: {
  fromFolder: number;
  fromDir: string;
  ids: string[];
  toFolder: number;
  toDir: string;
}) => invoke<Outcome>("files_move", { args });

export const deleteItems = (folderId: number | null, ids: string[]) =>
  invoke<Outcome>("files_delete", { args: { folderId, ids } });

/** Opens the system picker, then copies the books into `dir`. */
export const addFiles = (folderId: number, dir: string) =>
  invoke<Added>("files_add", { folderId, dir });

/** Book files dropped on the window go into this folder; null: the main
 *  folder, as elsewhere in the library. */
export const setDropTarget = (folderId: number | null, dir: string | null) =>
  invoke<void>("files_drop_target", { folderId, dir });
