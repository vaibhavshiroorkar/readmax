// First launch: give the library a main folder before anything else.
// Windows makes Documents\Readmax by itself; Android must ask, because a
// shared folder needs the system picker.
import { invoke } from "@tauri-apps/api/core";
import { addPickedFolder, libraryFolders, type Preview } from "./library";
import { loadMainFolder, setMainFolder } from "./mainFolder";

const DONE_KEY = "readmax.setup.done";

/** Where Android suggests the main folder, under shared storage. */
export const SUGGESTED_FOLDER = "Documents/Readmax";

export type FirstLaunchStep = "none" | "make" | "ask";

/** What the first launch still needs. A library that has a folder already
 *  (an older install) needs nothing. */
export function firstLaunchStep(
  folders: number,
  android: boolean,
): FirstLaunchStep {
  if (folders > 0) return "none";
  return android ? "ask" : "make";
}

export function markSetupDone() {
  localStorage.setItem(DONE_KEY, "1");
}

/** Runs the step that needs no answer (Windows makes the folder) and says
 *  which step it was; "ask" leaves the question to the page (Android). */
export async function startFirstLaunch(
  android: boolean,
): Promise<FirstLaunchStep> {
  if (localStorage.getItem(DONE_KEY) === "1") return "none";
  const folders = (await libraryFolders()).length;
  const step = firstLaunchStep(folders, android);
  if (step === "ask") return step;
  if (step === "make") await loadMainFolder();
  markSetupDone();
  return step;
}

/** Android: the picker, opened inside `startIn` when given. The picked
 *  folder is added and becomes the main folder. False when cancelled. */
export async function pickMainFolder(startIn?: string): Promise<boolean> {
  const preview = await invoke<Preview | null>("pick_library_folder", {
    startIn,
  });
  if (!preview) return false;
  const folder = await addPickedFolder();
  await setMainFolder(folder.id);
  markSetupDone();
  return true;
}
