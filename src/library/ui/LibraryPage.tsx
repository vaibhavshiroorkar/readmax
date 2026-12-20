import type { ComponentProps } from "react";
import { CatalogsView } from "../../catalog/CatalogsView";
import { InternetView } from "../../internet/InternetView";
import { SettingsView } from "../../settings/SettingsView";
import type { Snackbar } from "../../ui/Snackbar";
import type { Updates } from "../../update/useUpdate";
import { MyFiles } from "../files/MyFiles";
import type { LibraryState } from "../useLibrary";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { useGroupMotion } from "./groupMotion";
import type { LibraryView } from "./useLibraryView";

type BookProps = ComponentProps<typeof BookViews>;

export function LibraryPage({
  lv,
  lib,
  updates,
  noLibrary,
  covered,
  onAddFolder,
  snack,
  ...actions
}: Omit<BookProps, "dir"> & {
  lv: LibraryView;
  lib: LibraryState;
  updates: Updates;
  noLibrary: boolean;
  /** The side menu is open over the page. */
  covered: boolean;
  onAddFolder: () => void;
  snack: Pick<Snackbar, "show" | "dismiss">;
}) {
  const { view, setView } = lv;
  const path = lv.node?.path ?? null;
  const motion = useGroupMotion(path);
  switch (view.kind) {
    case "settings":
      return (
        <SettingsView
          updates={updates}
          category={view.category}
          onCategory={(category) => setView({ kind: "settings", category })}
          foldersPage={
            <FoldersView
              folders={lib.folders}
              lastReport={lib.lastReport}
              onChanged={lib.reload}
            />
          }
        />
      );
    case "catalogs":
      return <CatalogsView folders={lib.folders} />;
    case "internet":
      return <InternetView folders={lib.folders} covered={covered} />;
    case "files":
      return (
        <MyFiles
          books={lib.books ?? []}
          search={lv.search}
          onOpen={actions.onOpen}
          onDetails={actions.onDetails}
          onAddFolder={onAddFolder}
          onChanged={lib.reload}
          snack={snack}
        />
      );
    default:
      if (lib.books === null) return null;
      if (noLibrary && view.kind === "all")
        return <p className="hint">Use + to add a book or folder.</p>;
      // Keyed by the group, so each change of group plays the entrance.
      return (
        <div key={path ?? ""} className={motion || undefined}>
          <BookViews lv={lv} dir={lib.coverDir} {...actions} />
        </div>
      );
  }
}
