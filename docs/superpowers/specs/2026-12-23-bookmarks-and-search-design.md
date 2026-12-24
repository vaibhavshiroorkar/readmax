# Bookmarks (R2) and search inside a book (R1)

Status: approved 2026-12-24, with one change: comics have no search icon.

Two releases, bookmarks first. Highlights and notes (R3) come later and reuse
the table, the list and the sync file made here. They are not built now.

## Where the buttons go

Two icons join the top bar, at the right. The bottom bar stays as it is. Phone
and PC have the same bars; the PC adds Ctrl+D (bookmark) and Ctrl+F (search).

```
Phone                               PC
+------------------------------+    +------------------------------------------+
| <  Emma            [Q]  [B]  |    | <  Emma                       [Q]  [B]   |
|    Chapter 4                 |    |    Chapter 4                             |
+------------------------------+    +------------------------------------------+
|                              |    |                                          |
|       (page of text)         |    |             (page of text)               |
|                              |    |                                          |
+------------------------------+    +------------------------------------------+
| 34% ----o------------------- |    | 34% -------o---------------------------- |
| Contents  Text  Theme Layout |    |     Contents   Text   Theme   Layout     |
+------------------------------+    +------------------------------------------+
[Q] search    [B] bookmark: outline, or filled when this page has one
```

A comic is made of pictures, so it has no [Q], and Ctrl+F does nothing there.

## Bookmarks

- **Add or remove:** tap [B]. It fills in; tap again to remove. No dialog.
- **On the page:** with the bars hidden, a bookmarked page shows a small ribbon
  in its top right corner. It is not a button.
- **List:** the Contents sheet gets two tabs, Contents and Bookmarks. No new
  button. Highlights later become a third tab.

```
+------------------------------+
|  Contents   [Bookmarks]      |
|                              |
|  Chapter 4              34%  |
|  Harriet Smith's intimacy  x |
|  ------------------------    |
|  Chapter 9              61%  |
|  Mr. Knightley might quar  x |
+------------------------------+
```

- In book order. A tap jumps and closes the sheet. The x removes at once, and
  the snackbar offers Undo.
- The line of text is the first text on the page. A PDF page without text and
  a comic page show "Page 12". Comics show no chapter: theirs are file names.
- "This page has a bookmark" means the bookmarked spot is on the visible page.
  So it still works after a change of font size or on another screen. The spot
  is a few letters into the first line: the exact edge of a page moves by a
  letter between visits (measured in scrolled text, 2026-12-24).

### Store (schema version 15)

```sql
CREATE TABLE marks (
    id         TEXT PRIMARY KEY,  -- a random id, the same on every device
    hash       TEXT NOT NULL,     -- the book
    kind       TEXT NOT NULL,     -- 'bookmark'; highlights add their own
    locator    TEXT,              -- as in positions; NULL once deleted
    chapter    TEXT,
    text       TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX marks_by_hash ON marks(hash);
```

`hash` does not point at `books` on purpose. Deleting a book keeps its
bookmarks, so they are back if the book comes back. Highlights add columns for
colour and note in their own version.

### Sync

Each device writes `marks-<device>.json`: every mark, deleted ones included, of
the books it has. The newest change of each id wins, so two devices that both
add bookmarks keep them all. The rules are those of sub-libraries
(`placesSync.ts`).

- **Older versions** never read files with this name (verified: each engine
  lists by its own prefix). They keep working and show no bookmarks.
- **Direction per device:** Get only sends nothing, Send only takes nothing. A
  change of direction deletes nothing, as for sub-libraries.
- **Joining another account** deletes nothing. Bookmarks follow their book: a
  book kept apart keeps its bookmarks apart. For a book on both sides, the
  bookmarks of both are kept, whichever library was chosen. The reading place
  already works across that choice in the same way.
- **A lost library file** brings its bookmarks back. The database's own id
  (`Store::library_id`) tells sync that it is another one. Sync then reads every
  file again, its own first, before it writes.
- **Switching account and removing a device** treat the new file like the
  others (`devices.ts`, `switchAccount.ts`).

The marks stay out of `localStorage`, which holds about 5 MB: highlights
with notes could fill it. The page only remembers which files it has read.

## Search

- **Open:** tap [Q]. A tall sheet opens with the field focused. It searches a
  moment after typing stops, or at once on Enter. Capitals and accents do not
  matter ("cafe" finds "café"). No options.

```
+------------------------------+    after a tap on a result:
| [Q] knightley            x   |    +------------------------------+
| ==========------ 41 found    |    |   ... Mr. [Knightley], a     |
|                              |    |   sensible man about ...     |
| Chapter 1                    |    |                              |
|  ...Mr. KNIGHTLEY, a sens... |    +------------------------------+
|  ...said Mr. KNIGHTLEY, "... |    | <  3 of 41  >   Back to 34% x |
| Chapter 2                    |    +------------------------------+
+------------------------------+
```

- **Results** come in while the search runs, by chapter, with the words around
  each. A thin line shows progress. Typing again or closing the sheet stops
  the search; after a tap on a result it goes on behind the page. It lists the
  first 500 and says so if there are more.
- **After a jump** all matches on the page are marked. A small bar steps to the
  previous or next match. "Back to 34%" returns to where the reader was and
  ends the search; x ends it and stays here. [Q] opens the same results again.
- **No text:** comics have no [Q]. A scanned PDF says "This PDF is a scan: pictures of pages,
  with no text to search." A PDF with text on some pages only says how many
  pages have none.

### What foliate-js offers, and the choice

Checked in the pinned copy, 2026-12-23. `view.search()` walks all chapters,
gives excerpts and draws outlines. Three things rule it out as it is:

- Slow on long chapters (measured in Node on this PC): its default matching
  blocks the page for 481 ms on 500,000 characters. A phone is slower.
  Folding the text first and using `indexOf` takes 42 ms.
- Its fast mode throws when a match is the last text, and misses a phrase that
  crosses a line break (both reproduced).
- PDFs are skipped without a word: their sections have no `createDocument`, and
  fixed pages have no layer to draw matches on.

| Approach                                 | Trade-off                                                        |
| ---------------------------------------- | ---------------------------------------------------------------- |
| foliate's `view.search()`                | Least code. Freezes on long chapters, no PDF.                    |
| **Our matcher over foliate's documents** | One small tested file. All formats, one way to mark. Recommended |
| An index in Rust                         | Fastest. A second reader for each format, places may not match.  |

Ours takes each chapter from foliate's `createDocument()`, finds matches in
folded text, and turns them into places with foliate's `getCFI()`. It yields to
the page between chapters and checks for a cancel. PDFs need one small patch
(`scripts/lib/foliatePatches.ts`, which exists for this) that hands out a
page's text. Matches are marked with the browser's CSS highlights, which work
in PDF pages too (verified in the browser, 2026-12-24).

## Code

`ReaderScreen.tsx` is 391 lines, over the 300 limit. It is split first, with no
change in behaviour: text selection to `useTextSelection.ts`, taps, keys and
swipes to `useReaderInput.ts`. Bookmarks and search then come in as their own
hooks. The web version keeps bookmarks in the browser, without sync.

In code the search is `find` (`src/reader/find/`), because `search` already
means the web search on selected text (`search_web`, the selection bar).

## Tests

Test-first. Rust: the table, the newest change wins, deletes. Page: the sync
file against the in-memory Drive (two devices, deletes, each direction, each
join choice, an unknown kind), the matcher (accents, line breaks, end of text,
cancel). Then in the browser at phone and PC width, and on the emulator without
a Google account.

## Choices the user approved

1. Search and bookmark icons at the right of the top bar.
2. Bookmarks as a second tab in Contents, not a new button.
3. A small ribbon on a bookmarked page while the bars are hidden.
4. Joining an account: a book on both sides keeps the bookmarks of both.
5. Comics hide the search icon (first proposed: show it, with a message).
