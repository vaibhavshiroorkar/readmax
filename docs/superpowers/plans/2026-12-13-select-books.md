# Select several books Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Select several books and add them to a group, move them to another group, or remove them from this one (step 2 of the grouping design, release 0.4.15).

**Architecture:** One Rust store call changes many books' groups in one transaction. The page keeps the selection as a set of hashes in the library screen; the grid shows a check on selected books; a bar at the top and a row of actions at the bottom replace the normal chrome while selecting. A sheet picks the target group, or makes a new one from the typed name.

**Tech Stack:** Rust (rusqlite), React 19, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-library-grouping-design.md`, section "Selecting".

## Global Constraints

- Start: long-press a book on Android; Ctrl-click or Shift-click a book on the PC. Right-click on the PC still opens details. Shift-click selects the range from the last clicked book.
- While selecting, a tap on a book toggles it; nothing opens.
- Top bar: "N selected", "Select all", Cancel. Android back and Escape end selecting.
- Actions: "Add to group" always; "Move to group" and "Remove from this group" only inside one of your groups (the sidebar shelf view, or an opened tile when grouped by Groups).
- The picker lists groups by name, with a field that filters them; when the typed name matches no group, a "New group" button makes it and adds the books.
- One Rust call per action, atomic: a move never leaves a book in both or neither.
- Group names follow today's shelf rule (trimmed, not empty). Nesting comes in step 3.
- User-visible word: "group". The side menu keeps "Shelves" until step 3.

## Review Focus

- Moving books into the group they are already in: they must stay in it, not vanish (the add and the remove name the same group).
- Selecting, then a rescan removes one selected book: actions must skip hashes no longer in the library, not fail.
- Selecting in the search results, then clearing the search: the selection keeps books that are now off screen; the count must say so.
- Shift-click across a "rest" list and the tiles: the range covers only one grid's books.
- "New group" with a name that exists in another case ("fiction" vs "Fiction"): use the existing group, do not fail on the UNIQUE name.

---

### Task 1: Change many books' groups at once (Rust)

**Files:**

- Modify: `src-tauri/src/store/library.rs` (method and test)
- Modify: `src-tauri/src/library/commands.rs`, `src-tauri/src/lib.rs` (command)
- Modify: `src/library/library.ts` (typed call)

**Interfaces:**

- Produces:
  - `Store::change_shelves(&mut self, hashes: &[String], add: Option<i64>, remove: Option<i64>) -> rusqlite::Result<()>`: one transaction; removes first, then adds, so `add == remove` leaves the books in place. Unknown hashes are skipped.
  - Tauri command `change_shelves(hashes: Vec<String>, add: Option<i64>, remove: Option<i64>)`.
  - `changeShelves(hashes: string[], add: number | null, remove: number | null): Promise<void>` in `library.ts`.

- [x] **Step 1: Write the failing test** `moves_many_books_between_shelves_at_once`: two books on shelf A; `change_shelves([h1, h2, "gone"], Some(B), Some(A))` leaves both on B only; `change_shelves([h1], Some(B), Some(B))` leaves h1 on B; `change_shelves([h2], None, Some(B))` takes h2 off every shelf.
- [x] **Step 2: Run it and see it fail:** `cargo test --locked change_shelves` fails to compile (no method).
- [x] **Step 3: Implement** the method (with `INSERT ... SELECT ... WHERE EXISTS (SELECT 1 FROM books WHERE hash = ?)` so unknown hashes are skipped), the command, the registration and the TS call.
- [x] **Step 4: Run it and see it pass:** `cargo test --locked` passes.

### Task 2: Selecting in the library

**Files:**

- Create: `src/library/selection.ts`, `src/library/selection.test.ts`
- Create: `src/library/ui/GroupPicker.tsx`
- Modify: `src/library/ui/BookGrid.tsx`, `src/library/ui/LibraryScreen.tsx`, `src/library/ui/library.css`

**Interfaces:**

- Consumes: `changeShelves`, `createShelf` (Task 1 and existing).
- Produces:
  - `toggle(sel: ReadonlySet<string>, hash: string): Set<string>`
  - `selectRange(sel: ReadonlySet<string>, order: string[], from: string | null, to: string): Set<string>`: adds every hash between `from` and `to` in `order`, inclusive; with `from` null or not in `order`, adds `to` only.
  - `pickGroup(shelves: Shelf[], typed: string): { matches: Shelf[]; exact: Shelf | null; canCreate: boolean }`: filters by case-insensitive substring; `exact` is the case-insensitive equal name; `canCreate` is true when the trimmed text is not empty and there is no `exact`.
  - `BookGrid` gets optional `selected?: ReadonlySet<string>` and `onSelect?: (b: BookEntry, range: string[] | null) => void`: `range` is the grid's order for a Shift-click, null toggles one book. (Changed in building: the grid knows its own order, so it passes it rather than the raw keys.)
  - `GroupPicker({ shelves, title, onPick: (s: Shelf) => void, onCreate: (name: string) => void, onClose })`, a `Sheet`.

- [x] **Step 1: Write the failing tests** in `selection.test.ts`: `toggle` adds then removes; `selectRange` over `["a","b","c","d"]` from "b" to "d" adds b, c, d, and from "d" to "b" the same; with `from` null adds only `to`; `pickGroup` with "fi" finds "Fiction" and "Sci-fi" as matches, with "fiction" returns `exact` Fiction and `canCreate` false, with " " returns `canCreate` false, with "Poetry" returns `canCreate` true.
- [x] **Step 2: Run them and see them fail:** `npx vitest run src/library/selection.test.ts`.
- [x] **Step 3: Implement** `selection.ts`, then the UI: selection state in `LibraryScreen` (cleared when the view changes), the checks in `BookGrid`, the bars, `GroupPicker`, and the actions calling `changeShelves` then `lib.reload()`. Errors go through the existing `attempt()`.
- [x] **Step 4: Run all page checks:** `npm run -s typecheck; npx eslint .; npx prettier --check .; npx vitest run` all clean.
- [x] **Step 5: Check on the emulator:** long-press selects; taps toggle; Select all; Add to a new group; open that group from Group by Groups; Move to another group; Remove; back ends selecting.
- [x] **Step 6: Commit** with CHANGELOG Unreleased and PENDING updated.

## Changes made while building

- `LibraryScreen.tsx` was 560 lines, past the 300-line limit, so it was split first in its own commit: `useLibraryView`, `BookViews`, `LibraryToolbar`, `AddBooksSheet`. Adding selection then moved out `LibraryAppBar` and `PullIndicator`.
- Selection state lives in `useSelection`, not in `LibraryScreen`. `useLibraryView(lib, onLeave)` calls `onLeave` on every change of view, which ends a selection.
- A short status line confirms each action ("Moved 2 books to Trilogy."), cleared after 5 seconds. Without it, Add to group showed no change on screen.
- While selecting, group tiles and Continue reading are dimmed and take no taps, so a stray tap cannot leave the view.
- The picker's "Move to group" list leaves out the group being shown.
- The plan's first `pickGroup` test was wrong ("Sci-fi" does not contain "fic"); it searches "fi".
