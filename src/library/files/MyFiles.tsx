// My files: the real folders behind the library, as a file manager shows
// them (docs/superpowers/specs/2026-12-19-my-files-design.md). All books
// shows books by Readmax's own labels; this shows where the files are on
// this device, and changes them there.
import { useEffect, useMemo, useState } from "react";
import type { BookEntry } from "../books";
import { setMainFolder } from "../mainFolder";
import { readable } from "../grouping";
import { displayPath, libraryFiles, type LibraryFile } from "../library";
import { allowWrites, isReadOnlyFolder } from "../../catalog/api";
import { bookSyncSoon } from "../../sync/books/bookSync";
import { Icon } from "../../ui/Icon";
import { isAndroid } from "../../ui/platform";
import { usePresence } from "../../ui/presence";
import type { Snackbar } from "../../ui/Snackbar";
import { useHold } from "../ui/useHold";
import { useBackLayer } from "../../ui/useBackLayer";
import { logFailure } from "../../util/log";
import * as api from "./api";
import {
  AddSheet,
  DeleteSheet,
  FolderSheet,
  MoveSheet,
  NameSheet,
  SortSheet,
} from "./FileSheets";
import { FileTable, type Row } from "./FileTable";
import {
  addedText,
  formatSize,
  locationName,
  matches,
  outcomeText,
  sortItems,
  type FileItem,
  type Said,
  type Sort,
} from "./model";
import "./files.css";

interface Crumb {
  id: string;
  name: string;
}

/** Where My files is: a library folder (or, with `folderId` null, the
 *  books from outside any folder) and the folders opened inside it. */
interface Where {
  folderId: number | null;
  trail: Crumb[];
}

type Sheet =
  | { kind: "folder"; folder: api.Location }
  | { kind: "add" }
  | { kind: "new" }
  | { kind: "rename"; item: FileItem }
  | { kind: "move"; ids: string[] }
  | { kind: "delete"; ids: string[] }
  | { kind: "sort" };

const SORT_KEY = "readmax.files.sort";
const READ_ONLY = "Readmax can only change this folder once you allow it.";

function loadSort(): Sort {
  try {
    const saved = JSON.parse(localStorage.getItem(SORT_KEY) ?? "null") as Sort;
    if (saved && typeof saved.key === "string") return saved;
  } catch {
    // A bad saved value: start from the default.
  }
  return { key: "name", desc: false };
}

export function MyFiles({
  books,
  search,
  onOpen,
  onDetails,
  onAddFolder,
  onChanged,
  snack,
}: {
  books: BookEntry[];
  search: string;
  onOpen: (book: BookEntry) => void;
  onDetails: (book: BookEntry) => void;
  onAddFolder: () => void;
  /** Reloads the library after a change on disk. */
  onChanged: () => Promise<void>;
  snack: Pick<Snackbar, "show" | "dismiss">;
}) {
  const [where, setWhere] = useState<Where | null>(null);
  const [tops, setTops] = useState<api.Locations | null>(null);
  const [items, setItems] = useState<FileItem[] | null>(null);
  const [tick, setTick] = useState(0);
  const [sort, setSortState] = useState(loadSort);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const shown = usePresence(sheet);
  const hold = useHold();
  const [all, setAll] = useState<LibraryFile[] | null>(null);

  const here = where?.trail[where.trail.length - 1] ?? null;
  const dir = here?.id ?? null;
  const folderId = where?.folderId ?? null;
  const byHash = useMemo(() => new Map(books.map((b) => [b.hash, b])), [books]);
  const progressOf = (hash: string) => byHash.get(hash)?.progress ?? null;

  const setSort = (next: Sort) => {
    setSortState(next);
    localStorage.setItem(SORT_KEY, JSON.stringify(next));
  };
  /** `open`: the one book the message is about, to open from it. */
  const say = ({ notice, error }: Said, open?: BookEntry) => {
    if (notice)
      snack.show({
        text: notice,
        action: open && { label: "Open", run: () => onOpen(open) },
      });
    if (error) snack.show({ key: "files-error", text: error, tone: "error" });
  };

  // The top level: the library folders. Read again when the library changes.
  useEffect(() => {
    let alive = true;
    api.locations().then(
      (l) => alive && setTops(l),
      (e: unknown) => say({ notice: null, error: logFailure("FILES_TOP", e) }),
    );
    return () => {
      alive = false;
    };
    // say only shows a message; reading again for it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books, tick]);

  // The open folder, read from the disk each time.
  useEffect(() => {
    if (!where) return;
    let alive = true;
    api.listFolder(where.folderId, where.folderId === null ? null : dir).then(
      (next) => alive && setItems(next),
      (e: unknown) => {
        if (!alive) return;
        setItems([]);
        say({ notice: null, error: logFailure("FILES_LIST", e) });
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, dir, books, tick]);

  // Book files dropped on the window go into the open folder (PC).
  useEffect(() => {
    if (isAndroid || folderId === null || dir === null) return;
    api
      .setDropTarget(folderId, dir)
      .catch((e: unknown) => logFailure("FILES_DROP_TARGET", e));
    return () => {
      api
        .setDropTarget(null, null)
        .catch((e: unknown) => logFailure("FILES_DROP_TARGET", e));
    };
  }, [folderId, dir]);

  // Search looks in folders below too, through the library's own records.
  useEffect(() => {
    if (!search.trim()) return;
    let alive = true;
    libraryFiles().then(
      (files) => alive && setAll(files),
      (e: unknown) => logFailure("FILES_SEARCH", e),
    );
    return () => {
      alive = false;
    };
  }, [search, books]);

  const go = (next: Where | null) => {
    setSelected(new Set());
    setItems(null);
    setWhere(next);
  };
  const up = () => {
    if (!where || where.trail.length === 1) go(null);
    else go({ ...where, trail: where.trail.slice(0, -1) });
  };
  useBackLayer(where !== null, up);
  useBackLayer(selected.size > 0, () => setSelected(new Set()));

  /** Runs a change. A read-only Android folder offers to allow changes,
   *  then runs it again. */
  async function attempt(tag: string, action: () => Promise<void>) {
    try {
      await action();
    } catch (e) {
      const message = logFailure(tag, e);
      if (isReadOnlyFolder(message) && folderId !== null) {
        const id = folderId;
        snack.show({
          key: "files-error",
          text: READ_ONLY,
          tone: "error",
          action: {
            label: "Allow changes",
            run: () =>
              void allowWrites(id)
                .then((ok) => (ok ? attempt(tag, action) : undefined))
                .catch((err: unknown) =>
                  say({ notice: null, error: logFailure(tag, err) }),
                ),
          },
        });
      } else say({ notice: null, error: message });
    }
  }

  const changed = async () => {
    setSelected(new Set());
    setTick((t) => t + 1);
    await onChanged();
  };

  const rows: Row[] = useMemo(() => {
    if (!where || !items) return [];
    const words = search.trim();
    const visible = words ? items.filter((i) => matches(i.name, words)) : items;
    const own = sortItems(visible, sort, progressOf).map((item) => ({
      item,
      progress: item.hash ? progressOf(item.hash) : null,
    }));
    if (!words || !all || !dir || where.folderId === null) return own;
    // Books in folders below the open one.
    const base = readable(dir);
    const deeper = all
      .filter((f) => !f.missing && f.folderId === where.folderId)
      .filter((f) => {
        const path = readable(f.path);
        const rest = path.startsWith(`${base}/`)
          ? path.slice(base.length + 1)
          : "";
        return rest.includes("/") && matches(rest.split("/").pop()!, words);
      })
      .map((f) => {
        const path = readable(f.path);
        const rest = path.slice(base.length + 1);
        const name = rest.split("/").pop()!;
        return {
          item: {
            id: f.path,
            name: f.name ?? name,
            isDir: false,
            size: 0,
            mtime: 0,
            hash: f.hash,
          },
          progress: progressOf(f.hash),
          below: `In ${rest.slice(0, rest.length - name.length - 1)}`,
        };
      });
    return [...own, ...deeper];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, items, search, sort, all, dir, byHash]);

  const tap = (row: Row) => {
    const { item } = row;
    if (selected.size > 0 && !row.below) {
      toggle(item.id);
      return;
    }
    if (item.isDir && where) {
      go({
        ...where,
        trail: [...where.trail, { id: item.id, name: item.name }],
      });
      return;
    }
    const book = item.hash ? byHash.get(item.hash) : undefined;
    if (book) onOpen(book);
  };
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const picked = items?.filter((i) => selected.has(i.id)) ?? [];
  const one = picked.length === 1 ? picked[0] : null;
  const oneBook = one?.hash ? byHash.get(one.hash) : undefined;

  /** Saves downloads and synced books in `top` from now on. */
  const makeMain = (top: api.Location) => {
    setSheet(null);
    void attempt("SET_MAIN_FOLDER", async () => {
      await setMainFolder(top.folderId);
      snack.show({ text: `${locationName(top.path)} is now the main folder.` });
      await changed();
    });
  };

  const open = shown.shown;
  if (!where) {
    return (
      <div className="my-files">
        {tops === null ? (
          <p className="hint" role="status">
            Loading files...
          </p>
        ) : (
          <ul className="fm-rows fm-places">
            {tops.folders.map((top) => (
              <li key={top.folderId} className="fm-row">
                <button
                  className="fm-open"
                  onClick={() =>
                    go({
                      folderId: top.folderId,
                      trail: [{ id: top.path, name: locationName(top.path) }],
                    })
                  }
                  {...(top.main
                    ? {}
                    : hold(() => setSheet({ kind: "folder", folder: top })))}
                >
                  <Icon name="folder" />
                  <span className="fm-name">
                    <span>
                      {locationName(top.path)}
                      {top.main && <em className="fm-main">Main folder</em>}
                    </span>
                    <small className="fm-line">{displayPath(top.path)}</small>
                  </span>
                  <span className="fm-size">
                    {top.books === 1 ? "1 book" : `${top.books} books`},{" "}
                    {formatSize(top.bytes)}
                  </span>
                </button>
                {!top.main && (
                  <button
                    className="icon-btn fm-more"
                    aria-label={`Options for ${locationName(top.path)}`}
                    title="Options"
                    onClick={() => setSheet({ kind: "folder", folder: top })}
                  >
                    <Icon name="more" />
                  </button>
                )}
              </li>
            ))}
            {tops.elsewhere > 0 && (
              <li className="fm-row">
                <button
                  className="fm-open"
                  onClick={() =>
                    go({
                      folderId: null,
                      trail: [{ id: "", name: "Elsewhere" }],
                    })
                  }
                >
                  <Icon name="file" />
                  <span className="fm-name">
                    <span>Elsewhere</span>
                    <small className="fm-line">
                      Books added before there was a main folder
                    </small>
                  </span>
                  <span className="fm-size">
                    {tops.elsewhere === 1
                      ? "1 book"
                      : `${tops.elsewhere} books`}
                  </span>
                </button>
              </li>
            )}
          </ul>
        )}
        {tops?.folders.length === 0 && (
          <p className="hint">Add a folder with + to see it here.</p>
        )}
        <button
          className="primary add-books"
          aria-label="Add a folder"
          title="Add a folder"
          onClick={onAddFolder}
        >
          <Icon name="plus" size={26} />
        </button>
        {open?.kind === "folder" && (
          <FolderSheet
            name={locationName(open.folder.path)}
            leaving={shown.leaving}
            onClose={() => setSheet(null)}
            onMain={() => makeMain(open.folder)}
          />
        )}
      </div>
    );
  }

  const inFolder = where.folderId !== null && dir !== null;
  return (
    <div className="my-files">
      {selected.size > 0 ? (
        <div className="fm-bar fm-selecting">
          <button
            className="icon-btn"
            aria-label="Cancel selection"
            onClick={() => setSelected(new Set())}
          >
            <Icon name="close" />
          </button>
          <span className="fm-count">
            {selected.size}
            <span className="fm-count-word"> selected</span>
          </span>
          {one && inFolder && (
            <button onClick={() => setSheet({ kind: "rename", item: one })}>
              Rename
            </button>
          )}
          {inFolder && (
            <button
              onClick={() => setSheet({ kind: "move", ids: [...selected] })}
            >
              Move
            </button>
          )}
          <button
            className="danger"
            onClick={() => setSheet({ kind: "delete", ids: [...selected] })}
          >
            Delete
          </button>
          {oneBook && (
            <button onClick={() => onDetails(oneBook)}>Details</button>
          )}
        </div>
      ) : (
        <div className="fm-bar">
          <nav className="fm-path" aria-label="Folder path">
            <button onClick={() => go(null)}>My files</button>
            {where.trail.map((crumb, i) => (
              <span key={crumb.id || "elsewhere"}>
                <Icon name="chevron" size={16} />
                <button
                  aria-current={i === where.trail.length - 1 || undefined}
                  onClick={() =>
                    go({ ...where, trail: where.trail.slice(0, i + 1) })
                  }
                >
                  {crumb.name}
                </button>
              </span>
            ))}
          </nav>
          <button
            className="icon-btn fm-sort"
            aria-label="Sort"
            onClick={() => setSheet({ kind: "sort" })}
          >
            <Icon name="sort" />
          </button>
        </div>
      )}
      {items === null ? (
        <p className="hint" role="status">
          Loading files...
        </p>
      ) : rows.length === 0 ? (
        <p className="hint">
          {search ? "Nothing here matches." : "This folder is empty."}
        </p>
      ) : (
        <FileTable
          rows={rows}
          sort={sort}
          selected={selected}
          onSort={setSort}
          onTap={tap}
          onHold={(row) => toggle(row.item.id)}
        />
      )}
      {inFolder && selected.size === 0 && (
        <button
          className="primary add-books"
          aria-label="Add"
          title="Add files or a folder"
          onClick={() => setSheet({ kind: "add" })}
        >
          <Icon name="plus" size={26} />
        </button>
      )}
      {open?.kind === "add" && (
        <AddSheet
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onNewFolder={() => setSheet({ kind: "new" })}
          onAddFiles={() => {
            setSheet(null);
            void attempt("FILES_ADD", async () => {
              const out = await api.addFiles(where.folderId!, dir!);
              const already = out.already.map((a) => ({
                ...a,
                path: displayPath(a.path),
              }));
              const there =
                already.length === 1 ? byHash.get(already[0].hash) : undefined;
              say(addedText({ ...out, already }, here!.name), there);
              if (out.added.length) bookSyncSoon();
              await changed();
            });
          }}
        />
      )}
      {open?.kind === "new" && (
        <NameSheet
          title="New folder"
          initial="New folder"
          action="Create"
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onName={(name) =>
            void attempt("FILES_NEW_FOLDER", async () => {
              await api.newFolder(where.folderId!, dir!, name);
              setSheet(null);
              snack.show({ text: `Made ${name}.` });
              await changed();
            })
          }
        />
      )}
      {open?.kind === "rename" && (
        <NameSheet
          title={`Rename ${open.item.name}`}
          initial={open.item.name}
          action="Rename"
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onName={(name) => {
            const item = open.item;
            void attempt("FILES_RENAME", async () => {
              await api.renameItem(where.folderId!, dir!, item.id, name);
              setSheet(null);
              snack.show({ text: `Renamed to ${name}.` });
              await changed();
            });
          }}
        />
      )}
      {open?.kind === "move" && (
        <MoveSheet
          count={open.ids.length}
          from={dir!}
          moving={open.ids}
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onMove={(toFolder, toDir) => {
            const ids = open.ids;
            setSheet(null);
            void attempt("FILES_MOVE", async () => {
              const out = await api.moveItems({
                fromFolder: where.folderId!,
                fromDir: dir!,
                ids,
                toFolder,
                toDir,
              });
              say(outcomeText("Moved", out));
              await changed();
            });
          }}
        />
      )}
      {open?.kind === "delete" && (
        <DeleteSheet
          count={open.ids.length}
          books={(items ?? []).some(
            (i) => open.ids.includes(i.id) && (i.isDir || i.hash !== null),
          )}
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onDelete={() => {
            const ids = open.ids;
            setSheet(null);
            void attempt("FILES_DELETE", async () => {
              const out = await api.deleteItems(where.folderId, ids);
              say(outcomeText("Deleted", out));
              if (out.gone.length) bookSyncSoon();
              await changed();
            });
          }}
        />
      )}
      {open?.kind === "sort" && (
        <SortSheet
          sort={sort}
          leaving={shown.leaving}
          onClose={() => setSheet(null)}
          onSort={(next) => {
            setSort(next);
            setSheet(null);
          }}
        />
      )}
    </div>
  );
}
