# Library problems page, and a stricter duplicate check

Status: approved 2026-12-22, as written.

## What the user asked

- "keep duplicates somewhere else, maybe like conflicts inside settings which
  show stuff like error dups missing etc"
- "dups auto prevented if it already exists in readmax but using a stricter
  check rather than only name (should we?)"

## How it works today

Read in the code on 2026-12-22, not run.

- Readmax never compares names. A book's id is a partial MD5 of its file
  (`src-tauri/src/books/hash.rs`): twelve 1 KB samples. Two files with the
  same id are one book with two copies, never two books.
- "Duplicates" in the side menu lists books with two or more present files
  (`copies > 1`). It never lists two editions of the same title.
- **Add books and drag and drop cause false duplicates.** They record the
  picked file, then copy it into the main folder. Both files count, so the
  book shows under Duplicates (`add_opened`, `copy_opened_book`).
- They also say "Added" for a book that was already there.
- Internet and Catalog downloads save a second file even when the book is
  already there.
- A download of a book you once removed says "Saved", but the scan leaves it
  out without a word (`import_file`, `book_was_deleted`).
- My files already refuses a file whose id is in the library. Sync already
  matches by id.
- The id can be the same for two files that differ. Example: a PDF that got
  notes appended after the last sample. So the id alone is not proof enough
  to drop or delete a file.
- A file that fails during a scan shows only in the last scan's report, under
  Settings > Folders, until the app closes. A book that fails to open is not
  recorded.

## The check

| Compared with a book you have                      | Readmax does                                           |
| -------------------------------------------------- | ------------------------------------------------------ |
| Same id, same size, and same MD5 of the whole file | Same book: not added again                             |
| Same id, but the whole files differ                | Adds the file as a second copy, lists both on the page |
| Different id, same title and same author           | Adds it, lists a possible duplicate                    |
| Same title, author missing or different            | Two books, nothing listed                              |

- The whole file is read only when the id already matches, so a normal add
  costs nothing extra.
- Title and author are compared without case, punctuation and extra spaces.
  Two numbers in one series are never duplicates of each other.

## Each way in

| Way in                   | When the same book is already in a library folder   |
| ------------------------ | --------------------------------------------------- |
| Add books, drag and drop | Not copied. Your file stays where it is             |
| My files                 | Not copied, as now, with the full check             |
| Internet, Catalog        | The new download is dropped, never an older file    |
| Open with                | Opens the book, as now. No offer to add             |
| Folder scan              | Your files are left alone. The extra file is listed |
| Sync                     | Not downloaded, as now                              |

- The message is "Dune is already in your library." with an **Open** button.
  For several books it gives the number and has no button.
- If the book you have is missing its file, the new file brings it back, with
  its reading place.
- Downloading a book you once removed adds it again.
- Sync moves extra copies in Drive to Drive's trash when their ids match
  (`plan.ts`). It will also need Drive's MD5 of the whole file to match.

## The page: Settings > Library problems

It sits after Folders. Sections with nothing in them do not show.

```
Library problems

COULD NOT OPEN OR IMPORT
  Broken.epub                      [Try again] [Remove]
  Not a valid EPUB file

MISSING FILES
  Dune, Frank Herbert              [Locate] [Remove]
  Last seen in Books/SF/dune.epub

EXTRA COPIES
  Emma, Jane Austen                [Keep one copy]
  2 files: Books/emma.epub, Books/Old/emma.epub

POSSIBLE DUPLICATES
  Persuasion, Jane Austen          [Keep both] [Choose one]
  EPUB, 40% read. PDF, never opened
```

- **Try again** imports or opens the file again. The row goes away when it
  works, or when the file is gone.
- **Locate** opens the file picker. Only a file with the same id is accepted,
  so the reading place stays right. Another file gets a message that says so.
- **Keep one copy** opens a sheet: pick the file to keep, then "Delete 1
  file". Windows uses the Recycle Bin. Android deletes for good, and the
  sheet says so. Readmax compares the whole files first. If they differ, it
  deletes nothing, says so, and offers **Keep both** instead.
- **Keep both** hides that pair for good, and syncs with the other settings.
- **Choose one** opens a sheet: pick the book to keep. The other leaves the
  library, and its file stays on the disk. If another
  one was read more recently, the kept book takes its place as a percentage,
  since the files differ. The sheet says it may be a few pages off (the user,
  2026-12-22, after this design was approved).
- **Remove** on a book is today's "Remove from library": it asks first and
  leaves files alone. With sync on, that also removes the book from your
  other devices and moves its Drive copy to the trash, so the sheet says so.
- **Remove** on a file that never imported only clears the row. The row comes
  back if the file changes and fails again.
- Only files inside library folders count as extra copies. This clears the
  false duplicates that Add books made.
- Missing metadata and bad covers are not problems here, since those books
  open. They stay in the report under Folders.

**Count.** The Library problems row shows the number of rows on the page, and
nothing at zero. The Settings entry in the side menu shows the same number,
since Duplicates and Missing files leave that menu.

## Approaches

1. **Check at each way in, and one page for the rest (picked).** Nothing is
   dropped without a message, and scans never touch the user's files.
2. **Only the page, no prevention.** Less work, but Readmax keeps making the
   extra files that it then asks the user to clean up.
3. **A new id from the whole file.** One check everywhere, but every reading
   place, group and Drive copy is keyed by today's id, and every scan would
   read every book in full.

## Building it

- Rust: one `same_contents` check that every way in calls. A new table for
  failed opens and imports (schema version 13). Commands: list problems, try
  again, locate, keep one copy, clear a row. The page sends ids from the
  list; Rust checks them, as in My files.
- Page: `src/library/problems.ts` (rules, pure) and
  `src/settings/ProblemsCategory.tsx`. `duplicates` and `missing` leave
  `View`, `useLibraryView.ts` and `Sidebar.tsx`. The only addition to
  `Sidebar.tsx` is the count on Settings.
- Tests first, for each row of the two tables above. Then the browser at
  phone width, then the emulator without a Google account.

## Left out

- Getting a missing book back from Drive with a button.
- Comparing text to find the same edition in two formats.
- Files outside library folders are not rescanned. A missing one shows only
  after it fails to open, as now.
