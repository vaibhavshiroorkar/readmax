# Folder groups and a faster library

Approved by the user 2026-12-14 (two questions, both answered with the recommended choice).

## Groups as folders in the grid

The user wants to drop a book on another book to make a group that shows a preview of its first four books, holds books, and works inside other groups, "so people can group volumes together or similar topics together".

- **A group is a tile in the grid**, next to the books. Its cover is a 2 by 2 mosaic of the first four books in it (its own books first, then its subgroups'). The name and the book count sit under it.
- **Grouped books leave the main grid** (the user's choice). The top level shows group tiles, then the books in no group. Inside a group: its subgroups as tiles, then its own books. Search still finds every book, as a flat list without tiles.
- **The group tabs from 0.4.24 go** (the user's choice). Inside a group, a path row at the top (Library > Fiction > Fantasy) leads back up. Back on Android steps up one level, as before.
- **Dropping:**
  - on the middle of a book: a new "Untitled group" with both books, at the current level, and its rename sheet opens;
  - on the left or right edge of a book, with Manual order: the book moves before or after it, as in 0.4.24;
  - on a group tile: the book goes into that group (inside a group it moves, as before);
  - on the bar at the top while inside a group: it moves up a level, as before.
- **Tiles come first**, before the books, in every sort. Manual order applies to books only.
- Holding a tile (or right-clicking it) opens the group menu: Open, Rename or move, Delete.
- Unchanged: groups are labels, so a book can sit in several groups and shows inside each.

Not in this step: dragging a tile into another tile (nesting by drag), and ordering tiles by hand. Rename or move with a `/` path still nests a group.

## Speed

Measured or read from the code before changing anything (DECISIONS.md, "folder groups and a faster library"):

- Since 0.4.24, drawing a missing cover reloads the whole library after every single cover. Each reload re-reads every book from the database and redraws the grid, and each reload asks for another cover pass.
- Loading the library scans the group table once per book (no index on `shelf_books(hash)`): 4.3 s at 5,000 grouped books (DECISIONS.md, "10,000 books").
- The grid redraws every book on each reload, even when nothing about a book changed.

Fixes: one reload per cover pass, a cover pass only after a load or a scan, the index, and book cards that skip redrawing when their book did not change. Grid virtualization stays a separate item in PENDING.md; hiding grouped books already shrinks the top-level grid.
