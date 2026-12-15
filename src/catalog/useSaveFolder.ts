// The library folder downloads go to, shared by Online library and the
// Internet tab: the last one picked, else the first folder.
import { useState } from "react";
import type { Folder } from "../library/library";

const FOLDER_KEY = "readmax.catalogs.folder";

export function useSaveFolder(folders: Folder[]) {
  const [folderId, setFolderId] = useState<number | null>(
    () => Number(localStorage.getItem(FOLDER_KEY)) || null,
  );
  const target =
    folders.find((f) => f.id === folderId) ??
    (folders.length ? folders[0] : null);
  const pick = (id: number) => {
    setFolderId(id);
    localStorage.setItem(FOLDER_KEY, String(id));
  };
  return { target, pick };
}
