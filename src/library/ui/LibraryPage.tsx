import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import { InternetView } from "../../internet/InternetView";
import { ProblemsCategory } from "../../settings/ProblemsCategory";
import { SettingsView } from "../../settings/SettingsView";
import type { Snackbar } from "../../ui/Snackbar";
import type { Updates } from "../../update/useUpdate";
import { MyFiles } from "../files/MyFiles";
import type { LibraryState } from "../useLibrary";
import type { ProblemsState } from "../useProblems";
import { BookViews } from "./BookViews";
import { FoldersView } from "./FoldersView";
import { useGroupMotion } from "./groupMotion";
import type { LibraryView } from "./useLibraryView";

const Welcome = __WEB__ ? lazy(() => import("../../web/Welcome")) : null;

type BookProps = ComponentProps<typeof BookViews>;

export function LibraryPage({
  lv,
  lib,
  updates,
  noLibrary,
  covered,
  onAddFolder,
  onAddFile,
  problems,
  snack,
  tiersPage,
  ...actions
}: Omit<BookProps, "dir"> & {
  lv: LibraryView;
  lib: LibraryState;
  updates: Updates;
  noLibrary: boolean;
  /** The side menu or a book is open over the page. */
  covered: boolean;
  onAddFolder: () => void;
  onAddFile: () => void;
  problems: ProblemsState;
  snack: Pick<Snackbar, "show" | "dismiss">;
  tiersPage: ReactNode;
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
          problems={problems.count}
          problemsPage={
            <ProblemsCategory
              state={problems}
              onOpen={actions.onOpen}
              onChanged={lib.reload}
              snack={snack}
            />
          }
        />
      );
    case "internet":
      return (
        <InternetView
          folders={lib.folders}
          covered={covered}
          part={view.part}
          onOpen={actions.onOpen}
        />
      );
    case "tiers":
      return tiersPage;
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
        return Welcome ? (
          <Suspense fallback={null}>
            <Welcome onAdd={onAddFile} />
          </Suspense>
        ) : (
          <p className="hint">Use + to add a book or folder.</p>
        );
      // Keyed by the group, so each change of group plays the entrance.
      return (
        <div key={path ?? ""} className={motion || undefined}>
          <BookViews lv={lv} dir={lib.coverDir} {...actions} />
        </div>
      );
  }
}
