# Nested groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Groups inside groups by name path (`Fiction/Fantasy` sits in `Fiction`), with the tree in the side menu, the picker and the Group by Groups tiles, and rename and delete that act on a whole subtree (step 3 of the grouping design, release 0.4.16).

**Architecture:** No schema change. The store keeps one `shelves` row per named group; Rust owns the naming rules and does rename and delete of a subtree in one transaction each. The page builds the tree from the names with a pure function (`src/library/groupTree.ts`) and uses it for the side menu, the picker, the tiles and an opened group. Opened groups are keyed by path, not row id, because a parent can exist without a row.

**Tech Stack:** Rust (rusqlite), React 19, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-library-grouping-design.md`, "Names and the tree".

## Global Constraints

- `/` separates levels. Each level is trimmed; empty levels are dropped. A name with nothing left is refused.
- A name equal to another group's name ignoring case is refused, on create and on rename. A new group's parent levels take the case of an existing group (`fiction/Fantasy` beside `Fiction` is stored as `Fiction/Fantasy`).
- A parent exists implicitly: `Fiction/Fantasy` alone shows a `Fiction` node with no row. Adding books to it makes the row.
- Rename takes a path and renames every group in the subtree. Moving a group is a rename.
- Delete takes a path and either deletes the subtree, or deletes only that group and moves its children up a level. A collision on the move is refused. Books are never deleted.
- An opened group shows its child groups as tiles, then the books placed directly in it. A tile's count is the distinct books in it and below it. A search inside a group lists the matching books in it and below it.
- An empty group (a row with no books) still opens, from the side menu, so it can be renamed or deleted. Tiles still show only groups with books.
- The side menu's Shelves section becomes Groups, collapsed below the first level.
- Back (the app bar button and Android back) steps up one level.
- `LibraryScreen.tsx` does not grow: the opened group page, the tree in the side menu and the rename and delete sheets get their own files.

## Review Focus

- Rename `A` to `A/B` while `A/B` exists: the subtree moves to `A/B/...` and the old `A/B` becomes `A/B/B`, so no row collides. The update must not trip the UNIQUE index halfway (rename through temporary names).
- Rename `Fiction` to `fiction`: a change of case only, not a collision with itself.
- Delete `Fiction` (moving children up) with `Fiction/Fantasy` and a top-level `Fantasy`: refused, nothing changed.
- Case: `Fiction/x` and `fiction/y` from an old database or sync must still form one `Fiction` node.
- Names are compared in Rust with `to_lowercase`, not SQLite `lower()`, which folds ASCII only.

---

### Task 0: Move the group methods out of `store/library.rs` (cleanup)

`store/library.rs` is 443 lines before its tests, past the 400-line limit. Move `create_shelf`, `rename_shelf`, `delete_shelf`, `shelves`, `change_shelves`, `set_on_shelf` and their tests to `src-tauri/src/store/groups.rs`. No behavior change; `cargo test --locked` stays green. Own commit.

- [x] **Step 1:** Move the methods and tests; `cargo test --locked` passes.
- [x] **Step 2:** Commit.

### Task 1: Name paths in the store (Rust)

**Files:**

- Modify: `src-tauri/src/store/groups.rs` (methods and tests)
- Modify: `src-tauri/src/library/commands.rs`, `src-tauri/src/lib.rs` (commands)
- Modify: `src/library/library.ts` (typed calls)

**Interfaces:**

- Produces:
  - `pub fn group_path(name: &str) -> Option<String>`: the cleaned path, None when empty.
  - `Store::create_shelf(&self, name, now) -> crate::error::Result<Shelf>`: cleans the name, adopts the case of existing parent levels, refuses a case-insensitive collision.
  - `Store::rename_group(&mut self, from: &str, to: &str) -> crate::error::Result<()>`: one transaction over every group at `from` or below it.
  - `Store::delete_group(&mut self, path: &str, subgroups: bool) -> crate::error::Result<()>`: `subgroups` true deletes the subtree; false deletes `path`'s own row and moves its children up a level.
  - Commands `rename_group(from, to)`, `delete_group(path, subgroups)` replace `rename_shelf` and `delete_shelf` (neither has a caller on the page).
  - `renameGroup(from, to)`, `deleteGroup(path, subgroups)` in `library.ts`.

- [x] **Step 1: Write the failing tests:** `group_path` cleans `" Fiction// Fantasy / "` to `Fiction/Fantasy` and refuses `" / "`; create refuses `fiction` beside `Fiction` and stores `fiction/Fantasy` as `Fiction/Fantasy`; rename `Fiction` to `Books/Fiction` renames `Fiction` and `Fiction/Fantasy` and leaves `Fictional` alone; rename `A` to `A/B` with `A/B` present; rename to a taken name is refused and changes nothing; case-only rename works; delete with subgroups removes the subtree and keeps the books; delete without moves `A/Fiction/Fantasy` to `A/Fantasy`; delete without, colliding, is refused.
- [x] **Step 2: Run them and see them fail:** `cargo test --locked groups` fails to compile.
- [x] **Step 3: Implement** the methods, the commands, the registration and the TS calls.
- [x] **Step 4: Run them and see them pass:** `cargo test --locked`.

### Task 2: The tree (TypeScript)

**Files:**

- Create: `src/library/groupTree.ts`, `src/library/groupTree.test.ts`
- Modify: `src/library/grouping.ts` (Group by Groups uses the tree), `src/library/selection.ts` (`pickGroup` over tree nodes), their tests, `src/library/query.ts` (drop the `shelf` view)

**Interfaces:**

- Produces:
  - `groupPath(name: string): string`: as Rust's `group_path`, "" when empty. Same test cases.
  - `interface GroupNode { path: string; name: string; shelf: Shelf | null; children: GroupNode[] }`
  - `groupTree(shelves: Shelf[]): GroupNode[]`: sorted by name at each level, levels merged ignoring case.
  - `findGroup(tree, path): GroupNode | null` (ignoring case), `parentPath(path): string | null`, `flatten(tree): GroupNode[]` (depth first, with `depth`).
  - `booksUnder(books, node): BookEntry[]`, `booksIn(books, node): BookEntry[]` (direct only).
  - `groupTiles(books, nodes): BookGroup[]`: one tile per node with books under it; key `group:<path>`.
  - `groupBooks(..., "groups", ...)` returns the root tiles and the books in no group.
  - `pickGroup(nodes, typed)`: `matches` by path substring, `exact` by cleaned path ignoring case, `canCreate`; the typed name is cleaned with `groupPath`.

- [x] **Step 1: Write the failing tests** for each function above, including an implicit parent, merged case, distinct counts (a book in `Fiction` and `Fiction/Fantasy` counts once), and an empty group left out of the tiles.
- [x] **Step 2: Run them and see them fail:** `npx vitest run src/library`.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run them and see them pass.**

### Task 3: The pages

**Files:**

- Create: `src/library/ui/GroupView.tsx` (opened group: breadcrumb, Rename and Delete, child tiles, direct books), `src/library/ui/GroupTree.tsx` (side menu tree), `src/library/ui/GroupSheets.tsx` (rename and delete sheets)
- Modify: `Sidebar.tsx`, `GroupPicker.tsx`, `SelectionBar.tsx`, `BookViews.tsx`, `useLibraryView.ts`, `LibraryAppBar.tsx`, `LibraryScreen.tsx`, `library.css`

- [x] **Step 1:** `useLibraryView` keys opened groups by path, finds them in the tree, gives `subgroups`, and an `up()` that Back and the app bar share.
- [x] **Step 2:** The side menu tree, the picker tree, the group page with rename and delete.
- [x] **Step 3: Run all page checks:** `npm run -s typecheck; npx eslint .; npx prettier --check .; npx vitest run`.
- [x] **Step 4: Check at phone width** with `npm run dev` and a mocked library.
- [x] **Step 5: Check on the emulator:** make `Fiction/Fantasy` from the picker, see `Fiction` as a tile and in the side menu, open it, open `Fantasy`, Back twice, rename `Fiction`, delete with and without subgroups.
- [ ] **Step 6: Commit** with CHANGELOG Unreleased and PENDING updated.

## Changes made while building

- Task 0 grew a second cleanup: the three library test files each had their own `book()` factory, now one in `src/library/testing.ts`.
- The side menu section is `GroupTree.tsx`; the breadcrumb (`GroupCrumbs`) sits in the app bar above the title, not below the sort chips, so the path reads next to the group's name.
- `pickGroup` also gives the typed path the case of existing levels, so "New group" shows the name the store will save (`poems/New` shows as `Poems/New`).
- An opened group that has a row but no books stays open (the empty-group hint, Rename, Delete). In 0.4.15 an emptied group fell back to the tiles.
- The phone-width check used Playwright with an in-memory stand-in for the Tauri commands, injected as an init script (not in the repo).
- The emulator showed the rename field without focus: `Sheet` focused its own panel after mounting, taking the focus from an `autoFocus` field. Fixed in `Sheet` with a regression test (`src/ui/Sheet.test.tsx`).
- Known gap: while searching inside a group, Move and Remove act on the opened group's own row, so a matching book that sits only in a subgroup is not moved out of it.
