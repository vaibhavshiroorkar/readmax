// The main folder: where downloads, synced books and opened files go.
import { invoke } from "@tauri-apps/api/core";
import { isAndroid } from "../ui/platform";
import type { Folder } from "./library";

/** Where downloads went before the setting existed (0.4.30 and older). */
const OLD_KEY = "readmax.catalogs.folder";

/** Takes over the folder downloads went to before the setting, once. */
async function adoptOldFolder(): Promise<void> {
  const old = Number(localStorage.getItem(OLD_KEY));
  if (!old) return;
  await invoke("adopt_main_folder", { id: old });
  localStorage.removeItem(OLD_KEY);
}

/** The main folder, or null when the library has no folder. */
export async function currentMainFolder(): Promise<Folder | null> {
  await adoptOldFolder();
  return invoke<Folder | null>("main_folder");
}

/** The folder a download goes to. On Windows, with no folder at all, Rust
 *  makes Documents\Readmax; Android has none until the user adds one. */
export async function loadMainFolder(): Promise<Folder | null> {
  await adoptOldFolder();
  if (isAndroid) return invoke<Folder | null>("main_folder");
  return invoke<Folder | null>("ensure_main_folder");
}

export function setMainFolder(id: number): Promise<void> {
  return invoke("set_main_folder", { id });
}
