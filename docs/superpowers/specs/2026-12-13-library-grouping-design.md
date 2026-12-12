# Library grouping, Readest style

Status: approved by the user 2026-12-13.

## Intent

The user moved from Readest and wants the library organized the same way: books shown in group tiles, a "Group by" switch, groups made by selecting or dragging books, groups inside groups, and groups that follow the folders on disk. Readest's docs (readest.com/docs/library) describe the model; this design follows it except where noted.

## Goals

- A **Group by** switch on the library: None, Groups, Series, Authors, Tags, Status, Folders.
- Every grouping shows **tiles**: stacked covers, the name, a book count, and "N read". Opening a tile shows its books and subgroups, with a breadcrumb back.
- **Your own groups** (today's shelves) can **nest**, and a book can be in **several** groups (the user's choice, 2026-12-13: labels, not folders).
- **Selecting** several books: long-press on the phone, Ctrl-click or Shift-click on the PC. Then "Add to group", "Move to group", "Remove from this group".
- **Dragging** a book onto another book makes a new group with both; dropping on a group tile adds to it.

## Non-goals

- Reorder books by hand (Readest's "Custom order"). Sorting stays by title, author, added, read, progress.
- Group covers chosen by hand. A tile uses its first books' covers.
- Copying subfolders into groups at import (Readest's "Create groups from subfolders"). Group by Folders is a live view instead, see below.

## Anti-goals

- A second, separate grouping concept next to shelves. Shelves become groups; there is one thing to learn.
- Losing or silently changing a user's existing shelves.
- Dragging that breaks scrolling on the phone.

## Approaches considered

1. **Groups are labels (picked by the user).** Today's shelves become groups. A book can be in many. Nesting is added. Moving is "add here, remove there", offered as one "Move to group" action.
2. **Groups are folders, like Readest.** One place per book, moves by default. Simpler to picture, but existing shelves that overlap would have to be split by hand. Rejected: less flexible, and labels cover the one-group case.

For nesting, two ways to store it:

- **A. Name paths (my call).** A group named `Fiction/Fantasy` sits inside `Fiction`. No schema change; the tree is built from the names. Renaming `Fiction` renames every `Fiction/...` group in one transaction. Merging by name is easy for M5 sync, since two devices agree on names but not on row IDs.
- **B. A `parent_id` column.** Cheaper renames, but sync would have to map IDs between devices, and the tree can form loops that need checks.

Pick: A. What would change it: sync turning out to key groups by ID anyway.

## Design

### Names and the tree (my calls)

- `/` separates levels. Each level is trimmed; empty levels are dropped (`Fiction//Fantasy/` becomes `Fiction/Fantasy`). A name that collides with another, ignoring case, is refused.
- A parent level exists implicitly: making `Fiction/Fantasy` also shows a `Fiction` tile even if no group is named exactly `Fiction`. Adding a book "to Fiction" then creates the `Fiction` row.
- Opening a group shows its subgroups as tiles first, then the books placed directly in it. A tile's count is the distinct books in it and below it.
- Deleting a group asks whether to delete its subgroups too, or move them up a level. Books are never deleted, only their membership.
- Renaming a group renames its whole subtree. Moving a group is a rename (`Fiction/Fantasy` to `Fantasy`).
- The side menu's Shelves section is renamed **Groups** and shows the tree, collapsed below the first level.

### Group by

- A chip before the sort chips, "Group: None" and so on, remembered like the sort key (localStorage).
- **Groups**: the tree above; books in no group are shown after the tiles, under "Not in a group".
- **Series**: today's Series view, moved under the switch. The side menu's Series item opens Group by Series.
- **Authors**: one tile per author name. A book with several authors shows under each. Names split on `;`, `&` and the whole word "and" (so "Anderson" stays whole; my call).
- **Tags**: one tile per tag; a book shows under each of its tags.
- **Status**: three tiles worked out from progress: Not started (never opened), Reading (opened, under 99%), Finished (99% and up). No new stored field.
- **Folders**: tiles follow the subfolders of each library folder, built from each book's path relative to its library folder. On Android the path is the document ID inside the folder grant (`primary:Books/Comics/x.cbz`). Read-only: renaming happens on disk, and the next rescan shows it.
- Books whose files are all missing show in their groups, as they show in today's All books grid. (An earlier draft said they stay out "as in today's grid": false, checked in `inView`.)
- Books with no value for the grouping (no series, no author, no tags, in no group) show after the tiles under a heading: "Not in a series", "No author", "No tags", "Not in a group".
- Searching shows a flat list of matching books, as today. Grouping returns when the search is cleared.
- Group by None is today's grid.

### Selecting

- Long-press a book (phone) or Ctrl-click, Shift-click a book (PC) to start. A bar replaces the title bar: "N selected", Select all, Cancel.
- Actions: **Add to group**, **Move to group** (only inside a group: adds to the target, removes from this one), **Remove from this group** (only inside a group).
- "Add to group" opens a picker: the group tree, a search field, and "New group" which takes a name (with `/` for nesting).
- Back on Android, or Escape on the PC, ends selecting.

### Dragging

- Hold a book still for half a second, then drag. Over the middle of another book a ring appears; dropping there makes a group "Untitled group" (then "Untitled group 2", ...) with both books and opens its rename field.
- Dropping on a group tile adds the book to that group.
- Inside a group, a "Move up a level" bar appears at the top while dragging; dropping there moves the book to the parent group.
- Off while searching or selecting, and in Group by Series, Authors, Tags, Status and Folders, whose groups come from metadata or disk.
- On the phone, a long-press that is not followed by movement within half a second starts selecting instead of dragging. (Builder: measure this on the emulator; if it fights with scrolling, ship selecting first and keep dragging PC-only until fixed.)

## Constraints

- Existing shelves keep their names and books. With no `/` in their names they become top-level groups.
- Keep the store schema unless a step needs it; the name-path design needs no migration.
- A schema change, if any, backs the database up first (existing rule, `readmax.db.vN.bak`).
- Works with the Android back button at every level (`useBackLayer`).
- Each step ships as its own release with tests: pure grouping functions in `src/library/query.ts` with vitest, store changes with Rust tests.

## Order of delivery

1. Group by switch and tiles (None, Series, Authors, Tags, Status, Folders, Groups flat). 0.4.14.
2. Selecting with Add, Move, Remove. 0.4.15.
3. Nested groups: names with `/`, tree in the side menu, rename and delete subtrees. 0.4.16.
4. Dragging. 0.4.17.

## Left to the builder

- Tile layout details, reusing `SeriesGrid` where it fits.
- How the breadcrumb wraps on a narrow phone.
- Exact long-press timing, measured on the emulator.
