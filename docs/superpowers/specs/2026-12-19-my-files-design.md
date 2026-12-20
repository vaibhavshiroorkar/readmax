# My files as a file manager (design note, 2026-12-19, approved 2026-12-20)

The user, 2026-12-19: "My files seems redundant this way. It is supposed to
emulate PC/mobile files, so you can add to the Readmax folder, with a more
detailed view."

## Today, and why it overlaps

My files (`src/library/ui/MyFiles.tsx`) reads the library's `files` table,
groups the rows under one heading per library folder (plus "Added
individually") and shows each file's name and sub-path. A tap opens the book.
It never looks at the disk, has no folders to open, no size, date or
progress, and no actions. So it lists the same books as All books, only by
file name, and the places and groups already cover "my own arrangement".
(Verified: read the component and `Store::library_files`.)

## The split

|                      | All books, groups, places         | My files                                         |
| -------------------- | --------------------------------- | ------------------------------------------------ |
| Shows                | Books: cover, title, author       | Files and folders, as on the disk                |
| Arranged by          | Readmax's labels (groups, places) | The real folders                                 |
| Same on every device | Yes, through sync                 | No: each device's own disk                       |
| Changes              | Labels only, never files          | The disk: copy, new folder, rename, move, delete |

All books stays the place to read and organise. My files is the place to
see and change where the files are. Nothing from All books (covers, groups,
places, sort by author) appears in My files, and no file action appears in
All books.

## What the user sees

Top level, the locations Readmax can reach on this device:

```
My files                                  [+]
Readmax            Main folder   42 books, 310 MB
Comics             D:\Comics     12 books, 1.1 GB
Elsewhere          Books added before there was a main folder
```

- The main folder first, then the other library folders, then "Elsewhere"
  (only when such books exist; it lists them flat, with Open and Delete only).
- [+] at the top level is the existing Add a folder.

Inside a folder, a detailed list, folders first:

```
< Readmax > Fantasy                       [+]  Sort: Name v
Name                      Type   Size     Modified      Read
[dir] Earthsea            Folder 3 items  12 Dec 2026
Mistborn.epub             EPUB   1.2 MB   10 Dec 2026   34%
notes.txt                 TXT    2 KB     1 Dec 2026     (dimmed)
```

- PC: columns as above; a click on a header sorts by it (Name, Type, Size,
  Modified, Read).
- Phone width: two lines per row, the name, then "EPUB, 1.2 MB,
  10 Dec 2026, 34% read". A Sort menu replaces the headers.
- The path in the app bar leads back up; Android Back and the mouse's back
  button step up one folder.
- A tap on a folder opens it; on a book, opens the book; on another file,
  nothing (it is dimmed).
- Search filters by file name in the open folder and below.
- [+] inside a folder: Add files, New folder.
- Hold (phone) or right-click (PC) a row: Open, Rename, Move to, Delete, and
  Book details for a book. Holding then tapping more rows selects several;
  the bar then offers Move to and Delete. PC drag and drop of files from
  File Explorer onto an open folder copies them into that folder (today a
  drop goes to the main folder).

## Each action: disk, sync, Android permission

Book identity is the content hash, so a rename or move never changes the
book, its place in the text, its groups or its places.

| Action     | On disk                                                                                 | Sync                                                                                                    | Android (SAF)                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Add files  | Copies the picked files into the open folder. The originals stay.                       | A new book uploads at the next book sync, as any new book.                                              | The system file picker picks the files; Readmax copies through its tree grant. Needs write access.                    |
| New folder | Makes the folder.                                                                       | Nothing: folders do not sync, the Drive Readmax folder stays flat.                                      | `createDocument` as a folder. Needs write access.                                                                     |
| Rename     | Renames the file or folder.                                                             | Nothing changes: the Drive copy keeps its name, matched by hash.                                        | `renameDocument`. Needs write access.                                                                                 |
| Move to    | Moves into another folder of any library location.                                      | Nothing changes. A synced copy keeps its sync record, so a delete from another device still removes it. | `moveDocument` inside one tree; between two trees copy then delete, logged as a fallback. Needs write access on both. |
| Delete     | PC: to the Recycle Bin. Android: permanent (SAF has no trash), and the confirm says so. | See question 1.                                                                                         | `deleteDocument`. Needs write access.                                                                                 |

- Write access on Android: the main folder has it. A folder added before
  0.4.13 may be read-only (verified, `catalog_allow_writes` and the
  `grantWrite` command). The first change there shows "Allow changes in this
  folder", which opens the existing picker at that folder.
- SAF limit: Readmax sees only folders the user granted. To browse more, the
  user adds a folder (top level [+]). It cannot show the whole phone.
- Readmax updates its own database right after each action (new path,
  removed file), so the library does not show a missing book until the
  watcher or the next scan catches up. Android has no watcher, so this
  matters most there.

## Approaches considered

1. **Read the real folder each time it opens, joined with the library by
   path** (recommended). `source::list` already lists a PC path or an
   Android tree; the `files` table adds title and progress. Shows what is
   truly there, empty folders and other files included. Cost: one listing
   per folder opened, fast on PC, slower on SAF (a few hundred ms for a big
   folder, assumed; measure on the emulator).
2. **Build the tree from the `files` table only.** Instant, no disk access,
   but empty folders, new folders and other files never show, and it lags
   until the next scan. It would stay a list of books, which is the
   redundancy the user named.
3. **Open the system file manager** (Explorer, Files). Cheapest, but it is
   not inside Readmax, and Android cannot reliably open a SAF tree there.

## My calls (correct any)

- Other files (not books) show dimmed, with all actions except Open, so the
  view matches the disk.
- Missing files do not show here (they are not on the disk); the Missing
  files view stays.
- Adding a file that is already in the library (same hash) skips it and says
  where the book is, as Open a file does. Duplicates stay rare.
- Rename here renames the file only. The book title is the book-rename
  session's work and stays separate.
- PC Recycle Bin through the `trash` crate (small, MIT, maintained; a
  reversible choice).
- The side menu entry stays as it is; nothing in `SidePlaces.tsx` changes.

## Open questions

1. **Deleting a book file.** When it is the last copy of that book on this
   device, should it (a) delete the book from the library, which sync then
   deletes on every device (recommended: it is what Readmax's Delete and
   the two-way sync rule already do, and otherwise sync could bring the
   file back), or (b) remove it from this device only, keeping it on the
   others?
2. **Top level.** Only the library folders (recommended: the same on PC and
   Android, and every book shown is in the library), or on PC also the whole
   disk (drives, Documents, Downloads) like Explorer, with "Add to library"
   on any folder?

## Checks

- Unit tests first: the listing join (disk entries plus library rows), the
  sort, each Rust file action on a temp folder (database updated, hash
  unchanged), the delete rule, and the SAF path through the test provider in
  `source.rs`.
- Browser at phone width with a mocked listing: both layouts, sort, path,
  hold menu.
- Emulator, debug APK (fresh identifier): browse the main folder, add a
  file, new folder, rename, move, delete, and the read-only folder prompt.
- Windows debug build (`com.readmax.shots`, not the signed-in data folder):
  the same actions, Recycle Bin, a drop onto an open folder.

## Answers (2026-12-20)

Both recommended: deleting the last copy of a book deletes it from the
library, so sync deletes it on every device; the top level shows the
library folders only, on PC and phone alike.

## Built differently

- Hold or right-click selects the row instead of opening a menu. One bar
  then offers Rename, Move, Delete and Details for one row, Move and Delete
  for several. It stays one line at phone width, so selecting never pushes
  the list down.
- Search below the open folder finds books only (through the library's
  records), not other files: reading every subfolder from disk on each key
  would be slow on Android.
- A folder's own size is not shown: it would mean reading every folder
  under it.
