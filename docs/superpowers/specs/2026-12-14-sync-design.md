# Sync for the account: design note

M5 in `docs/PENDING.md`. Status: approved 2026-12-15 (the user, relayed by the session that started this one: "Turn sync on in this version as well"). Built the same day, with the changes under "Built differently". Builds on DECISIONS.md, "2026-12-10: Sync design" and "2026-12-12: sync research (M5)"; this note does not repeat their reasons.

## Goal

A signed-in user opens a book on the PC and lands on the page they last read on the phone, and back. Readmax syncs through a hidden folder in the user's own Google Drive (`drive.appdata`), with no Readmax server and no cost.

Non-goals for this milestone: highlights and notes (M6), reader settings (per device by design), shelves, tags and manual order, the book files themselves, providers other than Google (PENDING, "Other sign-in options for sync").

Success: on the emulator and on Windows, signed in to the same Google account, a page turn on one shows up on the other within one minute of opening the book there, with no prompt for a small move and one prompt for a large jump. Offline, nothing breaks and the Account page says when it last synced.

## What syncs first: reading positions

One record per page turn, the same `Locator` Readmax already saves (`src-tauri/src/books/models.rs`: CFI, fraction and snippet for EPUB; page index and total for PDF and comics), plus:

- `hash`: the book's content hash, so a renamed or moved file still matches.
- `at`: the device's clock, in ms.
- `device`: a random ID made on first sync, kept in the `settings` table.
- `seq`: a counter per device, so one device's records order correctly even if its clock jumps.

Only the reader's own moves create a record (already true: DECISIONS, "Positions are saved only for the reader's own moves"). Opening a book or changing the font never does, so a device that only opened a book cannot overwrite newer progress.

## Where it lives in Drive

- One file per device in the app-data folder: `positions-<device>.jsonl`, one record per line. Only that device writes it, so two devices never write the same file.
- Merge on read: for each book, the record with the newest `at` wins (KOSync's rule; never "furthest wins").
- A device rewrites its own file to one line per book when it passes 2,000 lines. Only the owner rewrites, so this is safe.

Efficient by construction:

- One `files.list` call (fields `id, name, modifiedTime`) tells which device files changed since the last pull. Only those are downloaded.
- Push is one upload of the device's own file, after page turns settle (30 s after the last turn), when a book closes, and when the app goes to the background.
- Pull runs at app start, on return to the app (at most every 30 s, like the Android rescan), and before a book opens (with a 3 s limit, so a slow network never holds the book back).
- A few KB per sync. The Drive limit, 325k quota units per user per minute, is far above this (verified in the 2026-12-10 entry).

## Applying a newer position

- A book that is not open: the local position updates quietly if the remote record is newer.
- The open book, or the book being opened: a small move (under 2% of the book, or within the same chapter) happens quietly. A larger jump asks once: "Your Pixel 8 is on page 212 (64%). Go there?" with Go there and Stay here. Stay here keeps the local page and does not ask again for that record.
- The prompt names the device by the name the user sees in Account (defaults to the device model or "Windows PC").

## Where it shows under Account

Signed out, the page stays as it is: "Sign in with Google", and a note that sync needs it.

Signed in:

```
Signed in as Sam Reader
Sync reading positions        [ on ]
Last synced 2 minutes ago     [Sync now]
This device: Windows PC
Sign out
```

- **Sync on or off.** On by default after sign-in, since signing in is how the user asks for sync. Off stops pushing and pulling; positions stay local.
- **Last synced**: "just now", "2 minutes ago", "Not synced yet", or the reason it failed: "Offline, will sync when connected", "Google Drive is full", "Sign in again: Google ended Readmax's access".
- **Sync now** runs a pull and a push at once.
- Sign out stops sync and keeps every local position. The files in Drive stay until the user removes Readmax from their Google account (verified in the 2026-12-12 entry: that deletes the app-data folder).

## Risks

- **CFI drift (unknown).** A CFI saved on the phone may land on a different paragraph on the PC if the two builds lay out the book differently. Milestone S5 tests this with one book on both before trusting the snippet fallback.
- **Wrong device clock (assumed rare).** A clock far off makes its records look newer or older. Each record carries `seq`, and the Account page warns when the device clock is more than 5 minutes from the `Date` header Google sends.
- **Sign-in is not usable yet.** See prerequisites.

## Prerequisites (before S1)

1. The final Desktop client ID and secret in `src-tauri/src/account/google.rs`. `main` has none (`DESKTOP_CLIENT = None`). An uncommitted pair dated 2026-12-14 sits in the worktree `.claude/worktrees/agitated-allen-2d6585`. The secret is public by design for desktop clients (DECISIONS, 2026-12-12).
2. The Google Cloud project set to In production. Homepage and privacy policy URLs are live at vaibhavshiroorkar.github.io/readmax-releases.
3. Sign-in checked on Windows and on the emulator, including a second `authorize()` on Android that returns a token with no prompt (M5, assumed so far).

## Milestones

Each ends with a test build and is checked on the emulator and Windows.

- **S0 Sign-in works.** Commit the client ID, the user publishes the project, sign in and out on both platforms.
- **S1 Drive files.** Rust: list, read and write this device's file in the app-data folder; the token from the existing sign-in. Tested against a local fake of the Drive API.
- **S2 Change log and merge.** Pure Rust: append, compact, merge by newest `at`, then `seq`. Unit tests, including two devices with clocks apart.
- **S3 Sync engine.** Pull and push triggers, applying newer positions to the `positions` table, a `sync_state` table for file IDs and last pull times. Positions sync with no UI except the reader moving.
- **S4 Account page.** The switch, Last synced, Sync now, error texts, device name.
- **S5 Large-jump prompt and CFI drift check.** The prompt in the reader; one book read on both devices to measure drift.
- **S6 Release.** Update the privacy policy in readmax-releases (it says sync is not built yet), then release as 0.6.0.

## Answers (2026-12-15)

1. The Desktop client in the `agitated-allen-2d6585` worktree is used, but not committed: `build.rs` bakes it in at build time from `READMAX_GOOGLE_CLIENT_ID` and `READMAX_GOOGLE_CLIENT_SECRET`, or from `~/.readmax/google-client.env` (the user's choice). The release build fails without it.
2. Google lets the maintainer's account sign in: the Android consent screen showed only "its own configuration data in your Google Drive" (verified on the emulator, 2026-12-15). Whether the project is In production or the account is a listed test user is unknown.
3. Sync is on by default after sign-in.

## Built differently

- **One JSON file per device, rewritten whole** (`positions-<device>.json`), not an append-only `.jsonl` log. Only its owner writes it, so the one-writer rule holds, and it needs no compaction. It holds only this device's own page turns (`positions.device IS NULL`); places taken from other devices stay in their owners' files.
- **No `seq` and no clock warning.** The newest `updatedAt` wins; a tie keeps the local place. The `Date` header is not readable from `fetch` across origins (assumed), so the clock check moved to PENDING as a suggestion.
- **Opening a book does not ask.** It opens at the newest place and, for a jump of 2% or more, says "Opened where you are on your PC (64%)" with **Back to 12%**. While reading, a newer place from another device shows "You are at 79% on your PC" with **Go there**; closing that notice saves the current page as the newest, so the book stays here.
- **Device names** are "your phone", "your PC", or "your other phone" when both are phones; no rename option.
- **The page does the Drive calls** (`src/sync/`), as sign-in already planned. Rust only lists this device's positions and applies others' (`sync_own_positions`, `sync_apply_positions`, migration 10 adds `positions.device`).
- **Pull** at launch, on return to the app (at most every 30 s), and before a book opens (3 s limit). **Push** 30 s after the last page turn, when the book closes, and when the app hides. Only changed files are downloaded (Drive's `modifiedTime`), and the device's own file is uploaded only when its content changed.

## Checked (2026-12-15)

- Unit tests: `src/sync/deviceFile.test.ts`, `src/sync/engine.test.ts` (fake Drive), `src-tauri/src/store/sync.rs`.
- Browser at phone width with a mock Drive: startup sync, the Account page, the Drive-full error, Off.
- Emulator, debug APK, the maintainer's Google account, real Drive: sign-in, the device file appears in the app-data folder; a second device simulated by uploading a `positions-fakepc.json` through WebView DevTools. Opening the book moved it to the PC's page with the notice; Back returned; a move while reading showed Go there after returning to the app; closing the notice kept the page. The test file was deleted afterwards.
- Not checked: Windows sign-in and sync end to end (needs the user's browser for consent), and two real devices.
