// Settings > Library problems: one row per thing to fix, each with the
// actions that fix it. Anything that deletes or removes asks in a sheet.
import { useState, type ReactNode } from "react";
import { allowWrites, isReadOnlyFolder } from "../catalog/api";
import type { BookEntry } from "../library/books";
import { formatSize } from "../library/files/model";
import { FILE_FATE } from "../library/fileFate";
import { deleteBook, displayPath } from "../library/library";
import {
  copiesKey,
  countProblems,
  dismissFailure,
  keepOneCopy,
  locateBook,
  pairKeys,
  takeLatestPlace,
  retryFailedFile,
  type CopyFile,
  type Failure,
} from "../library/problems";
import { displayTitle } from "../library/query";
import type { ProblemsState } from "../library/useProblems";
import { openErrorText } from "../reader/engine/openError";
import { bookSyncSoon } from "../sync/books/bookSync";
import { syncSoon } from "../sync/sync";
import { useSyncStatus } from "../sync/useSync";
import { isAndroid } from "../ui/platform";
import { usePresence } from "../ui/presence";
import { Sheet } from "../ui/Sheet";
import type { Snackbar } from "../ui/Snackbar";
import { logFailure } from "../util/log";
import { Button, Section } from "./Section";

type Ask =
  | { kind: "remove"; book: BookEntry }
  | { kind: "copies"; book: BookEntry; files: CopyFile[] }
  | { kind: "books"; books: BookEntry[] };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ProblemsCategory({
  state,
  onOpen,
  onChanged,
  snack,
}: {
  state: ProblemsState;
  onOpen: (book: BookEntry) => void;
  /** Reloads the library, and with it this page. */
  onChanged: () => Promise<void>;
  snack: Pick<Snackbar, "show" | "dismiss">;
}) {
  const { problems, keep } = state;
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const sheet = usePresence(ask);
  const close = () => setAsk(null);

  const say = (text: string) => snack.show({ text });

  /** Runs one action at a time, then reads the library again. */
  async function run(tag: string, action: () => Promise<void>) {
    setBusy(true);
    snack.dismiss("problems-error");
    try {
      await action();
    } catch (e) {
      const text = logFailure(tag, e);
      snack.show({ key: "problems-error", text, tone: "error" });
    }
    await onChanged();
    setBusy(false);
  }

  const retry = (failure: Failure) =>
    run("RETRY_FAILED", async () => {
      const how = await retryFailedFile(failure.id);
      if (how === "added") {
        bookSyncSoon();
        say(`Added ${failure.name}.`);
      } else if (how === "gone") say(`${failure.name} is no longer there.`);
      else say(`Trying ${failure.name} again...`);
    });

  const clear = (failure: Failure) =>
    run("DISMISS_FAILED", async () => {
      await dismissFailure(failure.id);
      say(`Cleared ${failure.name}. The file was not touched.`);
    });

  const locate = (book: BookEntry) =>
    run("LOCATE_FAILED", async () => {
      const how = await locateBook(book.hash);
      if (how === "found") {
        bookSyncSoon();
        say(`Found ${displayTitle(book)}.`);
      } else if (how === "different")
        snack.show({
          key: "problems-error",
          tone: "error",
          text: `That is a different file, so your place in ${displayTitle(book)} would not fit. Use Add books to add it as a new book.`,
        });
    });

  const remove = (books: BookEntry[], kept?: BookEntry) => {
    close();
    void run("DELETE_BOOK_FAILED", async () => {
      const place = kept ? await takeLatestPlace(kept, books) : null;
      if (place !== null) syncSoon();
      for (const b of books) await deleteBook(b.hash);
      bookSyncSoon();
      say(
        `Removed ${books.length === 1 ? displayTitle(books[0]) : plural(books.length, "book")}.` +
          (place === null
            ? ""
            : ` The one you kept opens at ${Math.round(place * 100)}%, where you last read.`),
      );
    });
  };

  async function deleteOthers(
    book: BookEntry,
    files: CopyFile[],
    keepPath: string,
  ) {
    const out = await keepOneCopy(book.hash, keepPath);
    if (out.differ) {
      snack.show({
        text: `These files of ${displayTitle(book)} are not the same, so nothing was deleted.`,
        action: {
          label: "Keep both",
          run: () => keep([copiesKey(book.hash)]),
        },
        sticky: true,
      });
      return;
    }
    if (out.deleted) say(`Deleted ${plural(out.deleted, "file")}.`);
    if (!out.failed.length) return;
    const text = out.failed.join(" ");
    const folder = files.find((f) => f.path !== keepPath)?.folderId;
    snack.show({
      key: "problems-error",
      text,
      tone: "error",
      action:
        isReadOnlyFolder(text) && folder !== undefined
          ? {
              label: "Allow changes",
              run: () =>
                void run("KEEP_ONE_FAILED", async () => {
                  if (await allowWrites(folder))
                    await deleteOthers(book, files, keepPath);
                }),
            }
          : undefined,
    });
  }

  if (countProblems(problems) === 0)
    return (
      <p className="settings-note" role="status">
        Nothing to fix.
      </p>
    );

  const shown = sheet.shown;
  return (
    <>
      {problems.failed.length > 0 && (
        <Section title="Could not open or import">
          {problems.failed.map(({ failure, book }) => (
            <Problem
              key={failure.id}
              title={book ? displayTitle(book) : failure.name}
              detail={openErrorText(failure.message)}
              busy={busy}
              actions={[
                [
                  "Try again",
                  () => (book ? onOpen(book) : void retry(failure)),
                ],
                [
                  "Remove",
                  () =>
                    book
                      ? setAsk({ kind: "remove", book })
                      : void clear(failure),
                ],
              ]}
            />
          ))}
        </Section>
      )}
      {problems.missing.length > 0 && (
        <Section title="Missing files">
          {problems.missing.map((book) => (
            <Problem
              key={book.hash}
              title={displayTitle(book)}
              detail={`Last seen at ${displayPath(book.path)}`}
              busy={busy}
              actions={[
                ["Locate", () => void locate(book)],
                ["Remove", () => setAsk({ kind: "remove", book })],
              ]}
            />
          ))}
        </Section>
      )}
      {problems.extras.length > 0 && (
        <Section title="Extra copies">
          {problems.extras.map(({ book, files }) => (
            <Problem
              key={book.hash}
              title={displayTitle(book)}
              detail={files.map((f) => (
                <span key={f.path}>{displayPath(f.path)}</span>
              ))}
              busy={busy}
              actions={[
                [
                  "Keep one copy",
                  () => setAsk({ kind: "copies", book, files }),
                ],
              ]}
            />
          ))}
        </Section>
      )}
      {problems.possible.length > 0 && (
        <Section title="Possible duplicates">
          {problems.possible.map((books) => (
            <Problem
              key={books.map((b) => b.hash).join()}
              title={displayTitle(books[0])}
              detail={
                <>
                  <span>{books[0].author}</span>
                  {books.map((b) => (
                    <span key={b.hash}>{displayPath(b.path)}</span>
                  ))}
                </>
              }
              busy={busy}
              actions={[
                [
                  books.length === 2 ? "Keep both" : "Keep all",
                  () => keep(pairKeys(books)),
                ],
                ["Choose one", () => setAsk({ kind: "books", books })],
              ]}
            />
          ))}
        </Section>
      )}

      {shown?.kind === "remove" && (
        <Sheet
          title="Remove from library"
          leaving={sheet.leaving}
          onClose={close}
        >
          <p className="hint">
            Remove {displayTitle(shown.book)} and its reading progress from
            Readmax? {FILE_FATE}
          </p>
          <SyncNote />
          <div className="sheet-actions">
            <button autoFocus onClick={close}>
              Cancel
            </button>
            <button className="danger" onClick={() => remove([shown.book])}>
              Remove book
            </button>
          </div>
        </Sheet>
      )}
      {shown?.kind === "copies" && (
        <ChooseSheet
          key={shown.book.hash}
          title="Keep one copy"
          choices={shown.files.map((f) => ({
            id: f.path,
            label: displayPath(f.path),
            hint: formatSize(f.size),
          }))}
          note={
            <p className="hint">
              Choose the file to keep. Readmax first checks that the files are
              the same.
            </p>
          }
          fate={(kept) => (
            <div className="hint problem-fate" role="status">
              {isAndroid
                ? "Deleted from this phone for good:"
                : "Goes to the Recycle Bin:"}
              {shown.files
                .filter((f) => f.path !== kept)
                .map((f) => (
                  <span key={f.path}>{displayPath(f.path)}</span>
                ))}
            </div>
          )}
          action={`Delete ${plural(shown.files.length - 1, "file")}`}
          leaving={sheet.leaving}
          onClose={close}
          onChoose={(path) => {
            close();
            void run("KEEP_ONE_FAILED", () =>
              deleteOthers(shown.book, shown.files, path),
            );
          }}
        />
      )}
      {shown?.kind === "books" && (
        <ChooseSheet
          key={shown.books[0].hash}
          title="Choose one"
          choices={shown.books.map((b) => ({
            id: b.hash,
            label: displayPath(b.path),
            hint: [
              b.format.toUpperCase(),
              b.pageCount && plural(b.pageCount, "page"),
              b.progress === null
                ? "not started"
                : `${Math.round(b.progress * 100)}% read`,
            ]
              .filter(Boolean)
              .join(", "),
          }))}
          note={
            <>
              <p className="hint">
                Choose the book to keep. The{" "}
                {shown.books.length === 2 ? "other leaves" : "others leave"}{" "}
                Readmax. If you read another one more recently, the book you
                keep opens where you stopped there. It may be a few pages off.
                {FILE_FATE}
              </p>
              <SyncNote />
            </>
          }
          action={`Remove ${plural(shown.books.length - 1, "book")}`}
          leaving={sheet.leaving}
          onClose={close}
          onChoose={(hash) =>
            remove(
              shown.books.filter((b) => b.hash !== hash),
              shown.books.find((b) => b.hash === hash),
            )
          }
        />
      )}
    </>
  );
}

function SyncNote() {
  const { on } = useSyncStatus();
  return (
    on && (
      <p className="hint">
        With sync on, this also removes it from your other devices and moves its
        copy in Drive to the trash.
      </p>
    )
  );
}

function Problem({
  title,
  detail,
  actions,
  busy,
}: {
  title: string;
  detail: ReactNode;
  actions: [label: string, run: () => void][];
  busy: boolean;
}) {
  return (
    <div className="settings-item problem">
      <span>{title}</span>
      <small>{detail}</small>
      <div className="settings-actions">
        {actions.map(([label, act]) => (
          <Button
            key={label}
            kind={label === "Remove" ? "danger" : "quiet"}
            aria-label={`${label}: ${title}`}
            disabled={busy}
            onClick={act}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function ChooseSheet({
  title,
  choices,
  note,
  fate,
  action,
  leaving,
  onChoose,
  onClose,
}: {
  title: string;
  choices: { id: string; label: string; hint: string }[];
  note: ReactNode;
  /** What happens to the ones not chosen, under the choices. */
  fate?: (chosen: string) => ReactNode;
  action: string;
  leaving: boolean;
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(choices[0].id);
  return (
    <Sheet title={title} leaving={leaving} onClose={onClose}>
      {note}
      <div role="radiogroup" aria-label={title}>
        {choices.map((c) => (
          <label key={c.id} className="sheet-option problem-choice">
            <input
              type="radio"
              name="problem-choice"
              checked={c.id === chosen}
              onChange={() => setChosen(c.id)}
            />
            <span>
              {c.label}
              <small>{c.hint}</small>
            </span>
          </label>
        ))}
      </div>
      {fate?.(chosen)}
      <div className="sheet-actions">
        <button onClick={onClose}>Cancel</button>
        <button className="danger" onClick={() => onChoose(chosen)}>
          {action}
        </button>
      </div>
    </Sheet>
  );
}
