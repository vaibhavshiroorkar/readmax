// The main folder: where downloads, synced books and opened files go.
import { invoke } from "@tauri-apps/api/core";
import { isAndroid } from "../ui/platform";
import type { Folder } from "./library";

/** Where downloads went before the setting existed (0.4.30 and older). */
const OLD_KEY = "readmax.catalogs.folder";

/** The main folder. Takes over the old download folder once. On Windows,
 *  with no folder at all, Rust makes Documents\Readmax; on Android there is
 *  none until the user adds a folder. */
export async function loadMainFolder(): Promise<Folder | null> {
  const old = Number(localStorage.getItem(OLD_KEY));
  if (old) {
    await invoke("adopt_main_folder", { id: old });
    localStorage.removeItem(OLD_KEY);
  }
  if (isAndroid) return invoke<Folder | null>("main_folder");
  return invoke<Folder | null>("ensure_main_folder");
}

export function setMainFolder(id: number): Promise<void> {
  return invoke("set_main_folder", { id });
}
