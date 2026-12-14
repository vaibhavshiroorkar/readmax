import type { ComponentProps } from "react";
import { CatalogsView } from "../../catalog/CatalogsView";
import { SettingsView } from "../../settings/SettingsView";
import type { LibraryState } from "../useLibrary";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { MyFiles } from "./MyFiles";
import type { LibraryView } from "./useLibraryView";

type BookProps = ComponentProps<typeof BookViews>;

export function LibraryPage({
  lv,
  lib,
  version,
  noLibrary,
  ...actions
}: Omit<BookProps, "dir"> & {
  lv: LibraryView;
  lib: LibraryState;
  version: string | null;
  noLibrary: boolean;
}) {
  const { view, setView } = lv;
  switch (view.kind) {
    case "settings":
      return (
        <SettingsView
          version={version}
          category={view.category}
          onCategory={(category) => setView({ kind: "settings", category })}
          onPreferences={() => setView({ kind: "settings" })}
        />
      );
    case "folders":
      return (
        <FoldersView
          folders={lib.folders}
          lastReport={lib.lastReport}
          onChanged={lib.reload}
        />
      );
    case "catalogs":
      return <CatalogsView folders={lib.folders} />;
    case "files":
      return (
        <MyFiles
          books={lv.books}
          folders={lib.folders}
          search={lv.search}
          onOpen={actions.onOpen}
          onDetails={actions.onDetails}
        />
      );
    default:
      if (lib.books === null) return null;
      if (noLibrary && view.kind === "all")
        return <p className="hint">Use + to add a book or folder.</p>;
      return <BookViews lv={lv} dir={lib.coverDir} {...actions} />;
  }
}
