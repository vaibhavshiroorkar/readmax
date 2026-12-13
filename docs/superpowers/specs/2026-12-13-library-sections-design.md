# Simpler library sections

Status: approved by the user 2026-12-13 ("release whenever you finish").

## Intent

The user found the library's sections repetitive: Continue reading shows twice, the side menu's Series item repeats the Group chip, and the online library is hard to find. They want one place for each thing, the book they are reading first, and getting new books to be obvious.

## Decisions

- **No Continue reading** (the user's call): the home row and the side menu item go. All books is ordered by Recently read, so the book in progress comes first. The grid already shows each book's progress bar.
- **Recently read is the default order** (the user's call). A saved order from before resets once (new storage key), so the user starts on Recently read; the sort chips still change it. Books never opened follow, by title.
- **The side menu** (my call): All books; the Groups tree; Needs a look (missing files, duplicates); then Online library, Folders and rules, Settings. Series and Tags leave the menu: Group by Series and Group by Tags cover them.
- **Online library** (my call): "Catalogs" is renamed "Online library" in the menu and the page title, and moves to just under All books. Add books gets a third choice, "Find books online". Changed in building: the Welcome page does not link to it, since saving from the online library needs a library folder first, and the Welcome page exists only before there is one.
- **Downloads already join the library**: saving a book from the online library queues a rescan of its folder (`catalog_download`), and the library reloads when the scan ends. Nothing to build.

## Approaches

1. Recent-first order, no row (the user's pick).
2. Keep a slim "Continue" row of one book. Rejected: the user asked to remove it.

## Non-goals

- A bottom tab bar for the online library: the user fetches known books rather than browsing (2026-12-13).

## Left to the builder

- The `reading`, `series` and `tag` views lose their last way in, so they leave the code (builder's call: no dead paths). An opened tile's Back then always returns to All books.
