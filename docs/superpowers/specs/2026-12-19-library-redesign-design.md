# Library redesign: a flat All books, a Shelf for groups

Requested 2026-12-19 from the phone. Status: on hold (the user, 2026-12-20),
not approved; the open questions at the end are unanswered.

## Why

The user wants All books to be the plain, complete list, and to organise in
a separate place that never changes what All books holds. They also want
full control of order (groups and books mixed), a shorter hold menu, faster
ways to pick many books, a better drop marker, and side menu places they can
order and give icons.

## How it works today (0.4.38)

- **All books** shows group tiles first, then only the books in no group.
  A grouped book is visible at the top level only inside its tile.
- **Groups** are labels in the store (`shelves`, `shelf_books`): a book can
  be in several. They nest by name path (`Fiction/Fantasy`) and sync by
  name. Groups have a `position` column; tiles always come before books.
- **Places** (side menu, below Internet) list groups by path and books by
  hash (`places.ts`). They never change the groups. They sync through
  `places-<device>.json`. Dragging is off inside a place, so it has no hand
  order (`BookViews.tsx`, `draggable`).
- **Hand order** of books is one list of hashes per scope in
  `readmax.libraryOrder`, synced as `library.order.<scope>`. A group's scope
  is `group-id:<local row id>` (`useLibraryView.ts`, `groupScope`). Row ids
  differ between devices, so a group's hand order does not reach the other
  device today. This redesign fixes that in passing.
- **Holding a book** on the phone selects it; the selection bar offers Add to
  group, Add to a place, Move to group, Remove from this group (or from the
  place) and Remove from library (`SelectionBar.tsx`). Each tile also has an
  info icon on its cover (`BookGrid.tsx`).
- **Drag** (`drag.ts`): a finger lifts a book after 500 ms; moving drags it,
  holding still 500 ms more selects. A mouse drags on its first move. A drop
  on a book's middle makes a group; its left or right fifth orders, shown by
  a 3 px bar beside the book (`drag.css`).

## Approaches considered

1. **Shelf is today's All books, moved (recommended).** All books becomes a
   flat list of every book. A new built-in section, Shelf, shows exactly what
   All books shows today: group tiles and the books in no group. Nothing in
   the store changes; every existing arrangement looks the same, under a new
   name. New books land in Shelf loose, ready to sort.
2. **Shelf is a built-in place you fill.** Same as a place, but it always
   holds every top-level group. Loose books show only when added. Cleaner
   "remove from here" rules, but new books never appear there, and every
   current loose book has to be copied in by a migration.
3. **No new section: a switch on All books** between flat and grouped. Least
   work, but grouping then has no home that "always stays".

Option 1 is the design below. Option 2 is open question 1.

## The design

### All books, Shelf and places

- **All books**: every book, flat, never tiles. Its own hand order
  (`library.order.all`). Groups and places never hide a book from it.
- **Shelf** (name to confirm, question 2): always in the side menu, cannot be
  deleted, can be renamed and given an icon. It shows the top-level group
  tiles and the books in no group, as All books does today. Inside it, groups
  open as folders, as now. A book in a group leaves Shelf's top level, as
  now.
- **Places** stay as they are: a named list of groups and books. They can now
  be ordered by hand (below).
- **Search** in Shelf or a place keeps today's flat result.

### Removing

The hold menu's **Remove from here** depends on where the book is shown:

| Where                                | Remove from here does                                                 | The book in All books |
| ------------------------------------ | --------------------------------------------------------------------- | --------------------- |
| Inside a group (in Shelf or a place) | Takes it out of that group only                                       | Stays                 |
| A place's own list                   | Takes it out of the place                                             | Stays                 |
| All books, or Shelf's top level      | Not offered: it is there because it is in the library, or in no group | -                     |

**Remove from library** is unchanged: it asks first, then removes the book and
its progress from Readmax on every device (book sync), leaving the file.

### Settings switch: the old linked behaviour

Settings has no library category today, so a new one, **Library**, holds one
switch: **Groups in All books**, off by default. On, All books shows group tiles
and hides grouped books, as in 0.4.38, and Shelf leaves the side menu (it would
be a copy). Synced like the other library settings (`library.groupsInAll`).

### Mixed hand order

- With Manual sort, each scope's order list holds books and groups together.
  A book entry is its hash (hex). A group entry is `group:<path in lower
case>`; the prefix cannot collide with a hash.
- Scopes: `all`, `shelf`, `place:<id>`, and `group:<path in lower case>`
  (replacing `group-id:<row id>`), so group orders now sync.
- Something not yet in a list (a new book or group) goes after everything in
  it, newest last for books, by name for groups. Builder may change this
  tie rule if the browser check shows it reads oddly.
- Other sorts (Title, Author, ...) keep tiles first, then books.
- Renaming or moving a group rewrites its entry and its own scope key, as
  `renameGroupInPlaces` does for places.
- After a reorder, the relative order of the groups in the list is also
  written to their `position` column, so anything still reading `position`
  (the group picker, older versions) agrees.
- Drop targets: a book's or a tile's left and right fifth order (book or tile,
  either way round); a book's middle makes a group; a tile's middle puts the
  dragged item into it. Today a tile dropped on a book does nothing; it will
  order.
- Dragging turns on in places and in Shelf. A book dropped on a book in a
  place makes a new group (named Group, Group 2, ...) and lists it in the
  place.
- "Sub-sections" in item 5 is read as places and groups, not the Section by
  headings (question 6).

### Hold menu

Holding a book (phone) or right-clicking it (PC) selects it. The bottom bar
then shows four buttons for one book:

**Rename**, **Remove from here** (only where the table above offers it),
**Remove from library**, **More info**.

- Rename opens a name sheet and calls the book-rename command the
  `book-rename` session is adding. If it is not on origin/main when this is
  built, Rename shows but says it is not ready yet, and the report says so.
- More info opens Book details, which the info icon did. The info icon on the
  cover goes. Tapping the title under a cover still opens details.
- On the PC, right-click selects and shows the same bar, instead of opening
  details at once (question 4).
- With two or more selected, Rename and More info leave the bar. Remove from
  here and Remove from library stay. Bulk add is question 3.
- Add to group, Add to a place and Move to group leave the bar. Adding is done
  by dragging, and by + then From your library inside a place or a group (the
  place picker, extended to groups).

### Picking many books

- **PC, rubber band.** Press on empty space in the grid (not on a book or a
  tile) and drag: a translucent box follows the pointer; every book it
  touches is selected while it touches. Ctrl or Shift keeps the earlier
  selection and adds to it. The page scrolls when the box nears the top or
  bottom edge. A press on a book still drags the book (0.4.38).
- **Phone, hold and slide** (Samsung Gallery style). Hold a book still until
  it is selected (as now: 500 ms to lift, 500 ms more still). Keep the finger
  down and slide across the grid: every book from the first to the one under
  the finger, in grid order, is selected; sliding back shrinks the run. Near
  the top or bottom edge the page scrolls. A hold that moves before it is
  selected still drags the book, so drag and slide never meet: time decides,
  as it does today. Group tiles are skipped; only books are selected.
- With books already selected, a hold and slide on an unselected book adds a
  run.
- The alternative is question 5.

### Drop marker

The 3 px bar goes. While the dragged item is over a book's or a tile's edge
zone for about 150 ms, the grid opens a gap there: the items after the spot
glide one place on (the 0.4.38 FLIP motion in `gridMotion.ts`), and an empty
rounded slot, the size of a tile with a dashed outline, shows where it will
land. Leaving the zone closes the gap. Hit tests use the layout captured when
the gap opened, so items sliding under the finger do not flicker between
targets. The middle-of-a-book ring (make a group) stays. With reduced motion
on, the slot shows without the glide.

### Ordering places and icons

- In the side menu, places (and Shelf) can be dragged up and down: a mouse
  drags on its first move; a finger holds 500 ms, then drags. A still hold
  opens the menu: Rename, **Icon**, Delete (Shelf has no Delete). All books
  and the fixed entries above it do not move.
- **Icon** opens a sheet of about 24 line icons drawn like the app's own
  (`Icon.tsx`): books, bookmark, star, heart, moon, sun, film, music, globe,
  flask, code, brush, graduation cap, briefcase, leaf, coffee, sword, ghost,
  child, puzzle, camera, pen, flag, and the default. Emoji are not offered
  (question 7).
- A place gets `position` (a number between its neighbours, so a move changes
  only the moved place and sync merges cleanly) and `icon` (a name). Both
  sync with the place; the newest copy of each place wins, as now. Shelf's
  name, icon and position sync as settings (`library.shelf.*`).

### Tile previews

Item 4 says a tile's preview looks different in All books and inside a group.
Both use the same component and the same preview rule today (`GroupTile.tsx`,
`groupTiles`), so the cause is not visible in the code. Plan: show the same
group in Shelf, in a place and nested in another group, compare screenshots at
phone width, and make them one rule: the group's first four books in that
group's own hand order, its own books before its subgroups'. A screenshot of
the difference would settle it (question 8).

## Migration

On the first launch of this version, once, on each device:

- Copy `library.order.all` to `library.order.shelf` (today's top-level order
  is Shelf's). All books keeps the same list, so books it already ordered stay
  in place and the rest follow.
- Put the top-level groups, in `position` order, in front of the books in
  `shelf`, and each group's subgroups in front of its books in its scope, so
  the first look is unchanged.
- Rename `group-id:<id>` scopes to `group:<path>`. Since 0.4.36 these keys
  sync, so this device also holds keys made from another device's row ids,
  which name a different group here. A key is renamed only when most of its
  books are in row `<id>` on this device; otherwise it is dropped (that
  group's books fall back to newest last, and the device that made it
  renames its own).
- A notice once: "Groups now live in Shelf. All books shows every book." with
  a link to the switch.
- Places get `position` from today's order (oldest first) and no icon.
- Each step only adds keys or renames on this device, then syncs. Two devices
  migrating at once write the same values, so either copy winning is fine.

**Older versions on another device** (until it updates): they ignore
`library.shelf.*` and `library.groupsInAll`; they skip group entries in an
order list (`booksFor` ranks only known hashes); a reorder there rewrites the
list without them, so on the new device those groups fall back to the end of
the list until moved again. Place `icon` and `position` survive an older
device's edits (it keeps unknown fields). Not a data loss risk.

## Not in this change

- Selecting group tiles (rubber band and slide pick books only).
- Dragging a whole selection as one pile (see question 3).
- Grid virtualization (separate PENDING item).

## Build order

Each step its own commit with tests that fail first, checked in the browser at
phone width, then on the emulator; mouse steps also on a Windows debug build
(fresh identifier, not signed in).

1. Flat All books, Shelf, the switch, migration.
2. Hold menu, info icon removed, right-click.
3. Mixed hand order, dragging in places, tile edges as order targets.
4. Drop gap.
5. PC rubber band.
6. Phone hold and slide.
7. Places: order and icons.
8. Tile previews.

## Open questions

1. **Item 1 was cut off** after "and you can". This design reads it as "...
   and you can make more sub-sections (places) besides it". Is that right,
   and is Shelf as today's All books (approach 1, new books land there loose)
   what you want, or should Shelf only hold what you put in it (approach 2)?
2. **The name** for the always-present section: Shelf (recommended), Library,
   or another.
3. **Bulk add.** With Add to group gone from the bar, putting 30 selected
   books in a group means 30 drags. Recommended: with two or more selected,
   the bar also shows **Add to...** (one picker for groups and places).
   Alternative: drag any selected book and the whole selection comes along
   (more work, later). Or neither.
4. **Right-click on the PC**: select and show the four buttons (recommended,
   same as the phone), or a small menu at the pointer with the same four?
5. **Phone gesture.** Recommended above: hold still about a second to select,
   then slide; a hold that moves sooner drags. Alternative (Samsung Gallery
   and Google Photos): a hold always selects at once and slides; to drag, hold
   a book that is already selected. The alternative feels snappier for
   selecting, but dragging one book takes two holds.
6. **"Manual sorting inside sub-sections"**: places and groups (this design),
   or also the Section by headings (Series, Authors, ...)?
7. **Icons**: the drawn set only (recommended), or emoji too?
8. **Which line** in item 8: the bar beside a book when ordering (this
   design), or the "Move up a level" bar at the top while dragging? And for
   item 4, a screenshot of the two tile previews, if you have one.
