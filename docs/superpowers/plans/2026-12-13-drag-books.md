# Drag books into groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Drag a book onto another book to make a group, onto a group tile to put it there, or onto "Move up a level" inside a group (step 4 of the grouping design, release 0.4.17).

**Architecture:** No store change: the drop runs the calls selecting already uses (`createShelf`, `changeShelves`, `renameGroup`). Pure functions in `src/library/drag.ts` decide the gesture (press, hold, drag, select) and what a drop does. A hook, `src/library/ui/useBookDrag.ts`, wires them to pointer events on the page, moves a small copy of the cover under the finger and marks the target. `BookViews` mounts it; `LibraryScreen.tsx` does not change.

**Tech Stack:** React 19, TypeScript, vitest, pointer and touch events.

**Spec:** `docs/superpowers/specs/2026-12-13-library-grouping-design.md`, section "Dragging".

## Global Constraints

- Hold a book still (within 8 px) for 500 ms: it lifts. Moving it then drags; a move before 500 ms is a scroll or a click, as today.
- On the phone, a lifted book that does not move within another 500 ms, or is let go, starts selecting (it replaces the long-press that selects today). The touch that lifted the book does not scroll the page.
- On the PC, a lifted book let go without moving is an ordinary click. Ctrl, Shift and the right button never start a drag.
- On: All books with Group by None or Groups, and inside one of your groups. Off: while searching or selecting, in Group by Series, Authors, Tags, Status and Folders, in Needs a look. Off, a long-press on the phone selects as before.
- Drop on the middle of another book (the cover less a fifth on each side): a new group "Untitled group" ("Untitled group 2", ... when taken, ignoring case) holds both books, and its Rename sheet opens where you are.
- Drop on a group tile: the book goes into that group.
- Inside a group, the drop moves rather than adds: the book leaves this group, so it does not still show in it. The new group from two books is made inside this group. (The spec says "add" for tiles; inside a group a book that was added but stays in the parent's list reads as nothing happened.)
- Inside a group, a "Move up a level" bar covers the top while dragging. Dropping there moves the book to the parent group, or out of every group from a top-level group.
- Dropping anywhere else, or a cancelled touch, changes nothing. A drop never also opens the book.
- Near the top or bottom edge the page scrolls, so far targets are reachable on the phone.

## Review Focus

- A drag that ends on its own book: nothing happens, and the click that follows must not open it.
- A long-press select on the phone: the click after the touch must not toggle the book off again.
- Pull to refresh at the top of the page while a book is lifted: must not pull.
- A target group that is only implied by its subgroups (no row): adding makes its row first, as the picker does.
- The new group's name inside `Fiction`: `Fiction/Untitled group`, numbered against Fiction's subgroups only.

---

### Task 1: Drag logic (pure)

**Files:**

- Create: `src/library/drag.ts`, `src/library/drag.test.ts`

**Interfaces:**

- `untitledGroup(tree: GroupNode[], parent: string | null): string`: the full path of the next free "Untitled group" name under `parent`.
- `step(g: Gesture, e: GestureEvent): { g: Gesture; effect: Effect }`: the press state machine. Phases `pressing`, `lifted`, `dragging`, `done`; events `move`, `tick`, `up`, `cancel`; effects `none`, `lift`, `drag`, `select`, `drop`, `end`.
- `inMiddle(rect, x, y): boolean`: the drop area of a book cover.
- `dropPlan(drag: { hash: string; from: GroupNode | null }, target: Target, tree: GroupNode[]): DropPlan | null`: `Target` is a book, a group path, or the up bar. The plan names the books, the group to add them to (or none), whether it is new, and the group to take them out of.

- [x] **Step 1: Write the failing tests** in `drag.test.ts` for each function: numbering and case of `untitledGroup`, every arrow of `step` (with the touch and mouse differences), the edges of `inMiddle`, and each kind of drop at the top level and inside a group, including a drop on the dragged book itself (null).
- [x] **Step 2: Run them and see them fail:** `npx vitest run src/library/drag.test.ts`.
- [x] **Step 3: Implement** `drag.ts`.
- [x] **Step 4: Run them and see them pass.**

### Task 2: The drag on the page

**Files:**

- Create: `src/library/ui/useBookDrag.ts`, `src/library/ui/DragLayer.tsx`
- Modify: `src/library/ui/BookViews.tsx`, `src/library/ui/BookGrid.tsx` (data attributes, long-press), `src/library/ui/Cover.tsx` (no native image drag), `src/ui/usePullToRefresh.ts` (a touch another gesture took is not a pull), `src/library/ui/groups.css`

- [x] **Step 1: Build** the hook and the layer: the lifted look, the cover copy under the pointer, the ring on the target, the up bar, edge scrolling, the click guard, the Rename sheet for a new group.
- [x] **Step 2: Check in the browser** at phone width with the mocked library (vite and Playwright, as for nested groups): drag a book onto a book, onto a tile, up a level; nothing on a search; a short press still opens.
- [x] **Step 3: Run all page checks:** `npm run -s typecheck; npm run lint; npm run format:check; npm test`.

### Task 3: The emulator

- [x] **Step 1: Measure** on the emulator with `adb shell input motionevent` (down, hold, move, up): a long-press with no move selects; hold then move drags and does not scroll; a quick swipe scrolls; a pull at the top still refreshes.
- [x] **Step 2: Decide:** if dragging fights with scrolling, ship selecting only on the phone, keep dragging on the PC, and write that here and in `docs/DECISIONS.md`.
- [x] **Step 3: Commit** with CHANGELOG Unreleased and PENDING updated.

## Changes made while building

- Inside a top-level group the bar reads "Take out of Fiction", not "Move up a level": there is no level above, and the drop takes the book out of the group.
- The new group's Rename sheet opens where you are (`DragLayer`), not on the group's own page, so a drag in All books does not move you elsewhere.
- Dragging is pointer-only. The keyboard path to the same result is selecting and Add to group.
- Browser check (Playwright, phone width, mocked backend): book on book makes `Untitled group` and opens Rename; Rename sends `rename_group`; a drop on the Fiction tile adds; inside Fiction a drop on a book makes `Fiction/Untitled group` and moves both; the bar takes a book out of Fiction; a drop back on its own book does nothing and opens nothing; a quick click opens; Ctrl-click selects; nothing lifts while searching.
- Emulator (Android 17, `input motionevent`): dragging does not fight scrolling, so it ships on the phone too (DECISIONS.md, 2026-12-13, "dragging books ships on the phone too"). Checked: still press selects; quick swipe and slow scroll scroll; hold then move drags onto a book (new group, Rename with the keyboard), onto a tile, and onto "Take out of Classics"; pull to refresh works; a lifted book dragged down at the top does not pull; a drop on empty space does nothing.
