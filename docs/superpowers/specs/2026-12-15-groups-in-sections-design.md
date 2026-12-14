# Group tiles inside sections

Approved by the user 2026-12-15, both questions answered with the recommended choice.

The user asked (2026-12-15): "allow sections and also tile grouping simultaneously, so I can keep common shows in tiles in the section page, Light Novels for example."

## What happens today

"Sections" are the Section by headings in Sort and sections: Series, Authors, Tags, Status, Folders. With a section choice on, every group tile sits in one row above all the headings. So when you drop one Light Novels book on another, the new group leaves the Light Novels section and lands in that top row.

## Proposal

- **A tile shows inside the sections its books are in.** Example, Section by Folders: the "Light Novels" heading shows a "Re:Zero" tile holding all its volumes, then the Light Novels books in no group. This works the way a book with two tags already shows under both tags.
- **A group is still one group.** Sections are worked out from the books (folder, tags, series), so there is no separate "group of Light Novels". A group whose books sit in two sections shows a tile in each. Opening either one opens the same group.
- **Grouped books stay inside their tile**, as at the top level without sections. Search still finds every book.
- **A group with no books** (just made with New group) shows in a row above the headings, as all tiles do today, so a new group is easy to find.
- **Inside a group**, its subgroups go into the sections the same way. The path row (Library > Re:Zero) and "Move up a level" do not change.
- **Every group action works in a section**, as at the top level:
  - drop a book on a book: a new "Group" (or "Group 2") at the level on screen, and its tile shows in that section;
  - drag a tile's edge onto another tile to order it, or its middle to nest it;
  - hold a tile for Rename and Delete;
  - New group in the + menu.
- **Tile order** is one order per level, as now. A section shows the tiles in that order, so moving a tile in one section moves it in the others too.

## Left to the builder

- The tile layout reuses `groupTiles` and the section finder in `grouping.ts`; no store change.
