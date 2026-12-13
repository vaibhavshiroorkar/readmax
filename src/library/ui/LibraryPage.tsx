// The library's main area: Settings, Folders, Online library, the welcome
// page, or the books of the current view.
import type { ComponentProps } from "react";
import { CatalogsView } from "../../catalog/CatalogsView";
import { SettingsView } from "../../settings/SettingsView";
import type { LibraryState } from "../useLibrary";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { Welcome } from "./Welcome";

type BookProps = ComponentProps<typeof BookViews>;

export function LibraryPage({
  lv,
  lib,
  version,
  noLibrary,
  onAddFolder,
  onOpenFile,
  ...books
}: Omit<BookProps, "dir"> & {
  lib: LibraryState;
  version: string | null;
  noLibrary: boolean;
  onAddFolder: () => void;
  onOpenFile: () => void;
}) {
  const { view, setView } = lv;
  if (view.kind === "settings")
    return (
      <SettingsView
        version={version}
        category={view.category}
        onCategory={(category) => setView({ kind: "settings", category })}
        onFolders={() => setView({ kind: "folders" })}
      />
    );
  if (view.kind === "folders")
    return (
      <FoldersView
        folders={lib.folders}
        lastReport={lib.lastReport}
        onAdd={onAddFolder}
        onChanged={lib.reload}
      />
    );
  if (view.kind === "catalogs")
    return <CatalogsView folders={lib.folders} onAddFolder={onAddFolder} />;
  if (lib.books === null) return null;
  if (noLibrary)
    return <Welcome onAddFolder={onAddFolder} onOpenFile={onOpenFile} />;
  return <BookViews lv={lv} dir={lib.coverDir} {...books} />;
}
