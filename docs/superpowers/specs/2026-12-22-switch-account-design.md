# Switch Google account, and bring the library along

Status: approved 2026-12-22, with one change: ask before merging into an
existing library (section "New account already has a library").

## What the user asked

"Ability to change mail and transfer sync smoothly." Readmax syncs with one
Google account. The user wants to move to another account and have books,
places in books, settings, groups, tags and places (sub-libraries) arrive
there, with nothing lost and no book twice.

## How sync works today (what the switch must respect)

- Small data lives in Drive's hidden app-data folder, one file per device:
  `positions-<id>.json`, `library-<id>.json`, `places-<id>.json`,
  `settings-<id>.json`, `device-<id>.json`, plus `names.json` and
  `direction.json` for the whole account (src/sync/*).
- Book files live in a `Readmax` folder in My Drive, found by an
  `appProperties.hash` on each file (src-tauri/src/book_sync). A book whose
  hash is already in the folder is never uploaded again
  (src/sync/books/plan.ts), so a union of two libraries has no duplicates.
- Every device already holds the merged result locally: positions applied,
  places merged, settings and groups as registers with their change times.
  So one device's local state is the whole library, except books still
  waiting to download there (no Wi-Fi, no space).
- localStorage holds caches tied to the account: Drive file ids, "already
  pushed" digests, the seen book copies. Two of them are dangerous after a
  switch: a stale "pushed" digest can skip an upload, and a stale list of
  seen copies could read the new, empty folder as "deleted in Drive". The
  second is already guarded (`readmax.books.seenFolder`), the first is not.
- Sign out today: Windows forgets and revokes the refresh token; Android
  revokes and clears the token. Signing in to another account afterwards
  works, but nothing says "this is a move", and the old caches stay.

## The flow (Account page)

Under the account name, a new link: **Switch account**. It opens one short
sheet:

1. "Move your library to another Google account. Your books stay on this
   device. Your old account's Drive is left as it is, so you can come back."
   Button: **Choose account**.
2. Readmax first finishes a sync with the old account (positions, places,
   settings, books). If books are still waiting to download here, it says
   "3 books are still only in your old Drive. Download them first, or move
   without them." with **Wait** and **Move anyway**.
3. It keeps a copy of the other devices' small files from the old app-data
   folder (a few KB, in memory), then opens Google's account picker. Windows
   adds `prompt=select_account consent` so the browser does not reuse the
   signed-in account.
4. Same account picked: "That is the account you already use." Nothing
   changes.
5. The new account is held apart, not yet in use: Windows keeps its tokens
   in memory and leaves the old refresh token in Credential Manager; Android
   keeps using the old account by name (below). If the new account's
   app-data folder already holds a library, Readmax asks first (next
   section). Nothing is written anywhere until the user goes on.
6. Readmax writes `moved.json` (`{version:1, to:"new@gmail.com", at}`) into
   the OLD app-data folder, then makes the new account the one in use and
   forgets the old one on this device. It revokes nothing (see "Built
   differently").
7. Readmax clears its account caches (list below), writes the old account's
   other-device files into the new app-data folder where the new one has no
   file of that name, deletes a `moved.json` there if one exists, then
   syncs as usual. This device's own files and all of its books upload
   through the normal path. Progress shows in the existing Sync status line.

### New account already has a library

When the new app-data folder holds any device file (`library-`,
`positions-`, `places-`, `settings-`), Readmax stops and asks: "new@gmail.com
already has a Readmax library from 2 devices. Merge your library into it?
Books are matched, so none is copied twice." **Merge** goes on with step 6.
**Cancel** forgets the new account's tokens and leaves
this device on the old account with nothing changed, in either Drive. An
empty new account gets no question.

### Holding two accounts for a moment

- Windows (src-tauri/src/account/desktop.rs): `account_switch_begin` runs
  the same browser sign-in, with `prompt=select_account consent`, but keeps
  the result in a pending slot and returns its access token.
  `account_switch_commit` saves it to Credential Manager;
  `account_switch_cancel` drops it.
- Android: Play services keeps a grant per Google account. Readmax picks the
  account with Android's own chooser (`AccountManager.newChooseAccountIntent`,
  always shown), then authorizes that account by name
  (`AuthorizationRequest.setAccount`). Readmax remembers the account in use
  by email and passes it on every token call, so "cancel" is simply going on
  with the old name.

### What is copied, and from where

| Data                                                   | Comes from                                                                                   |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Books on this device                                   | uploaded from this device (normal book sync)                                                 |
| Books only in the old Drive                            | downloaded here first (step 2), or left behind if the user picks Move anyway                 |
| Positions, places, settings, groups, tags, book titles | this device's merged state (normal sync), plus the other devices' files copied over (step 7) |
| Device names, main-device rule                         | `names.json` and `direction.json` copied if the new account has none                         |

Kept on purpose: the settings registers and their change times, so the
merge in the new account still knows which change is newest.

Cleared on switch: `readmax.sync.files`, `.pushed`, `.settingsFiles`,
`.settingsPushed`, `.placeFiles`, `.placesPushed`, `.metaSent`,
`.lastSynced`, and `readmax.books.seen`, `.seenFolder`, `.pushed`,
`.lists`, `.lastSynced`.

## Other devices still on the old account

They keep syncing with the old account and see nothing from the new one.
On their next sync they find `moved.json` and show, once per session, a
snackbar and a line on the Account page: "Your library moved to
new@gmail.com. Switch this device too." The button runs the same flow with
the new account suggested. Their local changes made in between come along
when they switch, by the normal merge.

## Undo

Switch back with the same link. The old Drive was never changed except for
`moved.json`, which a switch INTO an account deletes. Books and data added
in the new account come back to the old one by the same merge. Readmax
never deletes the new account's data; the user can remove it from Drive's
"Manage apps" if they want it gone.

## Approaches considered

1. **Re-upload from this device, plus the small files copied (chosen).**
   One device carries everything it holds; other devices' small files ride
   along. No two tokens at once, no new Rust transfer code. Cost: books only
   in the old Drive need a download here first.
2. **Copy Drive to Drive.** Drive cannot copy between accounts; every book
   would stream through the device anyway, needing both tokens at once and a
   new transfer path on Windows and Android. More code for the same result.
3. **Plain sign out and sign in.** Works today, but leaves stale caches
   (a skipped upload), tells other devices nothing, and drops books that
   only the old Drive had.

## Goals, non-goals

- Goal: nothing lost, no duplicate books, other devices told, a way back.
- Non-goal: deleting the old account's data. Non-goal: two accounts at
  once.
- Anti-goal: any local book removed by a switch.

## Checks

- Unit tests first: cache clearing keeps registers; the other-device file
  copy skips names already present; `moved.json` read and cleared; a switch
  to the same email is refused; the book plan after a switch uploads every
  local book once and deletes none.
- Browser at phone width with a faked Tauri; the emulator with a throwaway
  app id. Real Drive tests only in throwaway Google accounts, never the
  user's own Drive and never the `com.readmax.check` data folder.

## Open points (assumed, to check while building)

- Android: that `newChooseAccountIntent` needs no GET_ACCOUNTS permission
  and shows the picker even with one account. Assumed from the Android
  docs; checked on the emulator while building.
- The user has offered no second Google account, so the two-account Drive
  path is tested against the fake Drive only.

## Built differently

- **Nothing is revoked.** Android's docs say revoking removes every scope
  granted to the app, and Google's OAuth pages do not say that another
  device's sign-in survives. Revoking the old account could sign out the
  devices still on it, and cancelling could sign out devices already on the
  new one. The old grant can be removed at myaccount.google.com/permissions.
- **Android remembers "signed out".** With two grants standing, sign-out
  must not fall back to the other account by itself.
- **The main-device rule** is copied only to an empty account, and only when
  it is off or names this device. Otherwise this device would only receive
  there, and its library would never arrive. An account whose own rule names
  another device is refused before anything is written.
- **Sync is held during the switch**, so a run that began with the old
  account cannot write its caches afterwards. Leaving the page counts as
  Cancel.
- **Books only in the old Drive** are counted from the Drive folder itself,
  so they show with book sync off too. After a switch both parts of sync are
  on, as after a first sign-in.
- The question also comes when only this device kept a library in the other
  account, as when switching back.
