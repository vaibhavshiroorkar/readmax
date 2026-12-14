# Group tiles: order, nest, default names

Approved by the user 2026-12-15, as written.

The user asked (2026-12-14): "Ability to reorder groups and grouping groups and put the add group in the + instead of top right and remove 3 dots. also make it so it gives a default name when you group, you can rename by holding, dont say rename and move".

This finishes what the [folder groups design](2026-12-14-folder-groups-design.md) left out: dragging a tile into another tile, and ordering tiles by hand.

## What you see and do

- **Drag a group tile** the way you drag a book: hold it until it lifts, then move.
  - Drop on the middle of another tile: the group goes inside it (`A` becomes `B/A`, its subgroups and books come along).
  - Drop on the left or right edge of a tile: the group moves before or after it.
  - Drop on the "Move up a level" bar inside a group: the group moves up one level.
  - Drop on a book: nothing.
  - A name already taken at the new level is refused with a message; nothing moves.
- **Groups keep the order you give them** in every book sort. A group never placed by hand sorts by name after the placed ones, so a new group lands at the end. The side menu and the group picker follow the same order.
- **Hold a tile still** (touch) and it opens its menu after the lift: **Rename** first, then Delete. On the PC, right-click.
- **Rename edits the name only.** A `/` typed in it is dropped. Moving a group is by drag now; the "Use / to nest" hint goes.
- **Dropping a book on a book** makes a group with a default name at once, no sheet: "Group", then "Group 2", "Group 3", unique at that level. The notice says "Made Group 2 with A and B. Hold it to rename."
- **The path row** keeps only the path (Library > Fiction > Fantasy). New group and the three dots go.
- **The + button** gets "New group", beside Add a book and Add a folder. It opens a short sheet with the default name filled in and selected, and makes the group at the level on screen. You stay where you are; the new tile shows.

## Approaches for the tile order

1. **A `position` column on the groups table** (picked). A new migration adds it; NULL means never placed. A drag writes the new order of that level in one transaction. It survives a rename (rows keep their id), lives with the rest of the library in the database and its backups, and later sync can carry it.
2. A list in `localStorage`, like the hand order of books. No migration, but keyed by path it breaks on every rename, and it would be the second store of group data.
3. Numbered name prefixes ("01 Fiction"). Shows in the name; rejected.

## Details left to the builder (my calls)

- A group implied by its subgroups (no row of its own) gets a row when it is dragged or placed, as dropping a book on it already does.
- A nested group loses its place (position NULL) and lands at the end of its new level.
- The tile gesture reuses the book drag state machine (`drag.ts`): "select" on a still hold becomes "open the menu" for a tile.
- Unchanged: the group picker in the selection bar still accepts `Fiction/Fantasy` to make a nested group. Out of scope here.
