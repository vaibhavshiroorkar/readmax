// The open book's bookmarks: whether this page has one, adding, removing
// with Undo, and the changes other devices make meanwhile.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { BookEntry } from "../../library/books";
import { onSettingsSynced } from "../../sync/signals";
import { syncSoon } from "../../sync/sync";
import type { Snackbar } from "../../ui/Snackbar";
import { logFailure } from "../../util/log";
import { layerText, pageDocument, pagesInView } from "../engine/fixedPages";
import type { FoliateView, RelocateDetail } from "../engine/foliate";
import { snippetOf, toLocator, type Locator } from "../engine/locator";
import {
  bookOrder,
  isOnPage,
  mergeMarks,
  newBookmark,
  removed,
  restored,
  type Mark,
} from "./marks";
import { bookmarkPlace } from "./place";
import { bookMarks, marksSignal, saveMarks } from "./marksApi";

/** A bookmark is a rare, single change: no need to wait for more. */
const PUSH_MS = 3000;

export function useBookmarks(
  entry: BookEntry,
  view: FoliateView | null,
  location: RelocateDetail | null,
  snack: Pick<Snackbar, "show">,
  onError: (message: string) => void,
) {
  const { hash } = entry;
  const [marks, setMarks] = useState<Mark[]>([]);
  const load = useCallback(
    () =>
      bookMarks(hash).then(setMarks, (e: unknown) => {
        logFailure("MARKS_LOAD_FAILED", e);
      }),
    [hash],
  );
  useEffect(() => {
    void load();
    return onSettingsSynced((keys) => {
      if (keys.includes(marksSignal(hash))) void load();
    });
  }, [hash, load]);

  const list = useMemo(
    () => marks.filter((m) => !m.deleted).sort(bookOrder),
    [marks],
  );
  const place = location && view && toLocator(location, view.isFixedLayout);
  const onPage = useMemo(() => {
    if (!place || !view) return [];
    const pages = place.kind === "page" ? pagesInView(view, place.index) : [];
    return list.filter((m) => isOnPage(m, place, pages));
    // `place` is made anew on each render; `location` changes with the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, view, location]);

  function save(changed: Mark[]) {
    setMarks((now) => mergeMarks(now, changed));
    saveMarks(changed).then(
      () => syncSoon(PUSH_MS),
      (e: unknown) => {
        onError(
          `Could not save the bookmark: ${logFailure("MARKS_SAVE_FAILED", e)}`,
        );
        // Show what is stored, not what was meant to be.
        void load();
      },
    );
  }

  /** Bookmarks this page, or takes its bookmark away. */
  function toggle() {
    const at = view && location && bookmarkPlace(view, location);
    if (!at) return;
    const now = Date.now();
    if (onPage.length) return save(onPage.map((m) => removed(m, now)));
    // A comic's "chapters" are the names of its picture files.
    const chapter =
      entry.format === "cbz" ? null : location?.tocItem?.label?.trim() || null;
    save([newBookmark(hash, at, chapter, textAt(view, at), now)]);
  }

  function remove(mark: Mark) {
    const gone = removed(mark, Date.now());
    save([gone]);
    snack.show({
      key: "bookmark",
      text: "Bookmark removed.",
      action: {
        label: "Undo",
        run: () => save([restored(mark, gone, Date.now())]),
      },
    });
  }

  return { list, here: onPage.length > 0, toggle, remove };
}

/** The first words on the page. */
function textAt(view: FoliateView, place: Locator): string | null {
  return place.kind === "cfi"
    ? place.snippet
    : snippetOf(layerText(pageDocument(view, place.index)));
}
