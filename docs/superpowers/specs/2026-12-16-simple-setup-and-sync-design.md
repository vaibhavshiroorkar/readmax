# Simple setup and one Sync switch (design note, 2026-12-16, approved)

The user asked for two things, quoted: "during setup ask for main folder or
if possible create a main folder called Readmax by default with ability to
change in settings" and "Simplify sync into one thing, it shares book and
progress across with advanced dropdown if u want to customize".

## 1. A main folder from the first launch

- Windows: on the first launch with no folders, Readmax makes
  `Documents\Readmax`, watches it and makes it the main folder. Nothing to
  answer. Today this happens only on the first download or book sync
  (`ensure_main_folder`).
- Android: an app cannot watch a shared folder without the system folder
  picker, so the first launch shows one setup sheet:
  "Your books live in a folder. Readmax made Documents/Readmax for you."
  [Use this folder] opens the picker already inside that folder; the user
  taps "Use this folder" and "Allow". [Choose another folder] opens the
  picker at the top. [Not now] closes the sheet; it does not come back, and
  the library's "Add a folder" stays as today.
  - Assumed: an app may make a folder in Documents without a permission
    (scoped storage allows writing there). Checked on the emulator before
    relying on it; if it fails, the picker opens in Documents and the user
    makes the folder with the picker's "New folder".
- Changing it later stays where it is: Settings, Folders and rules, Main
  folder.
- Existing installs that already have a folder see nothing new.

## 2. One Sync switch

Account, signed in, becomes:

```
Sync                               [ On | Off ]
Your books and your place in each book, on all your devices.
Books synced 2 minutes ago.

v Advanced
    Books                          [ On | Off ]
    Reading progress               [ On | Off ]
    Use mobile data for books      [ On | Off ]   (Android)
    Sync now
    Where it goes: books in a Readmax folder in your Drive, places in a
    hidden app folder. 13 books, 590 KB; 14 GB free.
```

- Sync On turns both parts on. If Google has not yet allowed the Readmax
  folder (drive.file), Google asks once, as today's "Sync books" does.
- Sync Off turns both parts off. Books already on this device stay.
- When the two parts differ, the switch shows neither On nor Off pressed
  and the line under it says which part is on, e.g. "Only reading progress
  syncs. See Advanced."
- Signing in asks Google for both permissions on one screen, and both parts
  start on. One sign-in, everything syncs.
- Existing users keep their current state. Someone with only reading
  progress on sees "Only reading progress syncs"; one tap on Sync On adds
  books.
- The size and free-space line moves into Advanced. The first time books
  sync, the line under the switch says "Copying N books (X MB) to your
  Drive", so the size is still shown before anything large happens.

## 3. Autosync (asked 2026-12-17: "Also autosync")

Sync already ran on its own at launch, when the app comes back, as it hides,
after a page turn and after new books arrive. The gap was an app left open
and visible, like a PC window: the other device's changes waited for a
switch away and back. Now sync also runs every 5 minutes while the app is
on screen. Sync now stays under Advanced for the impatient.

### Addition, 2026-12-19: sync on its own, within seconds

The user: "autosync instantly and seamless, why do I have to click Sync every
time?" Five minutes between pulls was the gap: a change on the phone reached
a PC window left open only after up to 5 minutes, and a page turn waited 30 s
before it even left the phone.

- A check, not a full sync, keeps up: one list of the app-data folder
  (`src/sync/watch.ts`). Every device writes only its own files, named by its
  id, so the other devices' names and modified times say whether anything
  changed. The full sync runs only when something did.
- When: a full sync at launch, when the connection returns (`online`), and
  every 5 minutes as a fallback. A check every 20 s while the app is in
  front, every 60 s while a PC window is open behind others, at once on
  return or window focus (not twice within 10 s), never while hidden.
- Pushes: page turns 10 s after the last (was 30 s), settings 3 s (was 5 s),
  places and books 3 s. A slower push no longer delays a quicker one queued
  before it.
- Cost (Drive API quotas page, read 2026-12-19): a list is 100 quota units,
  an edit 50, a download 200. A device in front spends 300 units a minute on
  checks, plus about 700 per full sync. The free Standard tier allows
  325,000 units a minute per user and 1,000,000 per project, with no daily
  cap and no charges. The project limit is the one to watch: it fits about
  3,000 devices in front at once on checks alone.
- Status stays quiet: the Account page's "Syncing..." and "synced N minutes
  ago" lines, and its error line. A failed check is logged, not shown; the
  next full sync shows any error.

## Not in this change

- Choosing which folders sync (PENDING item stays).
- The places sections work in the other session (`src/library/places.ts`
  and friends, `SettingsView.tsx`).

## Checks

- Unit tests for the switch state (both, one, none) and the first-run rule.
- Windows debug build with an empty data folder: Documents\Readmax appears
  at launch (a test identifier keeps the real one untouched).
- Android emulator with app data cleared: the sheet shows, the folder is
  made, the picker opens inside it, and the folder becomes the main folder.
- Account: On, Off and mixed states on both platforms.
