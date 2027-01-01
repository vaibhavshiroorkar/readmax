// The Tier lists page: your lists by name, or one of them with its rows.
import { useRef, useState } from "react";
import type { BookEntry } from "../library/books";
import type { CoverDirs } from "../library/library";
import { Cover, MadeCover } from "../library/ui/Cover";
import { NameForm } from "../library/ui/GroupSheets";
import { PlacePicker } from "../library/ui/PlacePicker";
import { Icon } from "../ui/Icon";
import { isAndroid } from "../ui/platform";
import { usePresence } from "../ui/presence";
import { Sheet } from "../ui/Sheet";
import {
  addToTierList,
  changeTierRow,
  createTierList,
  placeTierBook,
  removeFromTierList,
} from "./api";
import { tierColour } from "./colours";
import { TierBookSheet } from "./TierBookSheet";
import { TierRowSheet } from "./TierRowSheet";
import {
  addedText,
  boardOf,
  countBooks,
  MAX_NAME,
  type Shown,
  type TierList,
  type Tiers,
} from "./tiers";
import { useTierDrag } from "./useTierDrag";
import "./tiers.css";

interface Props {
  tiers: Tiers;
  /** The open list; null shows them all. */
  list: TierList | null;
  books: BookEntry[];
  dir: CoverDirs;
  /** Runs a change, reads the lists again and shows what went wrong. */
  change: (run: () => Promise<void>) => Promise<void>;
  say: (text: string) => void;
  onOpen: (book: BookEntry) => void;
  onDetails: (book: BookEntry) => void;
  onList: (id: string) => void;
}

/** Adds books to a list, making it first when `to` is a new name. Returns
 *  what to say. */
export async function addToList(
  to: TierList | string,
  hashes: string[],
): Promise<string> {
  const list = typeof to === "string" ? await createTierList(to) : to;
  const added = await addToTierList(list.id, hashes);
  return addedText(added, hashes.length, list.name);
}

export function TiersView({ list, ...props }: Props) {
  return list ? (
    <OneList key={list.id} list={list} {...props} />
  ) : (
    <AllLists {...props} />
  );
}

function AllLists({ tiers, change, onList }: Omit<Props, "list">) {
  const [naming, setNaming] = useState(false);
  const sheet = usePresence(naming || null);
  const booksIn = (id: string) =>
    tiers.books.filter((b) => b.list === id).length;

  function create(name: string) {
    setNaming(false);
    void change(async () => onList((await createTierList(name)).id));
  }

  return (
    <div className="tier-lists">
      {tiers.lists.length === 0 && (
        <p className="hint">
          No tier lists yet. Make one, add books, and rank them from S to D.
        </p>
      )}
      <ul className="file-list">
        {tiers.lists.map((l) => (
          <li key={l.id}>
            <button className="file-row" onClick={() => onList(l.id)}>
              <Icon name="tiers" size={24} />
              <span className="file-label">
                {l.name}
                <small>{countBooks(booksIn(l.id))}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button className="with-icon" onClick={() => setNaming(true)}>
        <Icon name="plus" />
        New list
      </button>
      {sheet.shown && (
        <Sheet
          title="New list"
          leaving={sheet.leaving}
          onClose={() => setNaming(false)}
        >
          <NameForm
            kind="list"
            initial=""
            action="Create list"
            maxLength={MAX_NAME}
            onName={create}
          />
        </Sheet>
      )}
    </div>
  );
}

function OneList({
  list,
  tiers,
  books,
  dir,
  change,
  say,
  onOpen,
  onDetails,
}: Omit<Props, "list" | "onList"> & { list: TierList }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [pickedRow, setPickedRow] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const unranked = useRef<HTMLElement>(null);
  const place = (hash: string, row: number | null, before: string | null) =>
    void change(() => placeTierBook(list.id, hash, row, before));
  useTierDrag({ onPlace: place, onHeld: setPicked });
  const bookSheet = usePresence(picked);
  const rowSheet = usePresence(pickedRow);
  const addSheet = usePresence(adding || null);
  const board = boardOf(list, tiers.books, books);
  const all = [...board.rows.flatMap((r) => r.books), ...board.unranked];
  const book = all.find((b) => b.hash === bookSheet.shown);
  const row = list.rows.find((r) => r.id === rowSheet.shown);
  // A name wider than a letter or two needs a wider column.
  const wide = list.rows.some((r) => r.name.length > 3);
  const listed = new Set(all.map((b) => b.hash));

  const covers = (row: Shown[]) => (
    <ul className="tier-books">
      {row.map((b) => (
        <li
          key={b.hash}
          data-tier-book={b.hash}
          onContextMenu={(e) => {
            // A finger that holds is about to drag.
            const { pointerType } = e.nativeEvent as PointerEvent;
            if (isAndroid || pointerType === "touch") e.preventDefault();
          }}
        >
          <button
            className={b.entry?.copies ? "tier-book" : "tier-book book-missing"}
            title={b.title}
            aria-label={b.entry ? b.title : `${b.title}, not in your library`}
            onClick={() => setPicked(b.hash)}
          >
            {b.entry ? (
              <Cover book={b.entry} dir={dir} />
            ) : (
              <MadeCover hash={b.hash} title={b.title} author={b.author} />
            )}
          </button>
        </li>
      ))}
    </ul>
  );

  const rows = (
    <div className={wide ? "tier-board tier-board-wide" : "tier-board"}>
      {board.rows.map((r) => (
        <section
          className="tier-row"
          key={r.id}
          aria-label={r.name}
          data-tier-row={r.id}
        >
          <h2 style={tierColour(r.colour)}>
            <button
              aria-label={`${r.name}: name and colour`}
              title="Name and colour"
              onClick={() => setPickedRow(r.id)}
            >
              {r.name}
            </button>
          </h2>
          {covers(r.books)}
        </section>
      ))}
    </div>
  );
  const notRanked = (
    <section
      className="tier-unranked"
      aria-label="Not ranked"
      data-tier-row=""
      ref={unranked}
    >
      <div className="tier-unranked-head">
        <h2>Not ranked ({board.unranked.length})</h2>
        <button className="with-icon" onClick={() => setAdding(true)}>
          <Icon name="plus" />
          Add books
        </button>
      </div>
      {all.length === 0 && (
        <p className="hint">
          Add books, then drag each one to a row, or tap it to pick a row.
        </p>
      )}
      {covers(board.unranked)}
    </section>
  );

  return (
    <>
      {/* Below the rows of an empty list, Add books would be off the screen. */}
      {all.length === 0 ? (
        <>
          {notRanked}
          {rows}
        </>
      ) : (
        <>
          {rows}
          {notRanked}
        </>
      )}
      {book && (
        <TierBookSheet
          book={book}
          board={board}
          leaving={bookSheet.leaving}
          onClose={() => setPicked(null)}
          onPlace={(row, before) => place(book.hash, row, before)}
          onOpen={(b) => (b.copies ? onOpen(b) : onDetails(b))}
          onRemove={() =>
            void change(async () => {
              await removeFromTierList(list.id, book.hash);
              say(`Took ${book.title} out of ${list.name}.`);
            })
          }
        />
      )}
      {row && (
        <TierRowSheet
          row={row}
          leaving={rowSheet.leaving}
          onClose={() => setPickedRow(null)}
          onChange={(to) =>
            void change(() => changeTierRow(list.id, row.id, to))
          }
        />
      )}
      {addSheet.shown && (
        <PlacePicker
          title={`Add to ${list.name}`}
          initial={[]}
          tree={null}
          books={books.filter((b) => !listed.has(b.hash))}
          leaving={addSheet.leaving}
          onClose={() => setAdding(false)}
          onDone={({ books: hashes }) => {
            setAdding(false);
            if (hashes.length)
              void change(async () => say(await addToList(list, hashes))).then(
                () => unranked.current?.scrollIntoView(),
              );
          }}
        />
      )}
    </>
  );
}
