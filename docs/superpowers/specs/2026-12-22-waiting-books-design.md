# Books waiting for another device to upload

Status: approved 2026-12-22. Part 3 uses one new Android permission,
`RECEIVE_BOOT_COMPLETED`, which was allowed the same day.

## What the user asked

Account said "12 books waiting for another device to upload." The user:
"what is this? why isn't it automatic?" Ten were real books on the phone. Two
were empty test entries from an old test device.

## 1. Say which device, and why

Account now says, for each device: "10 books are on your phone (Pixel 8). It
uploads them on Wi-Fi with Readmax open."

- The name comes from `names.json` (the user's own name), else from
  `device-<id>.json` (the model). Without either: "your phone".
- A book on several devices counts once: for a device that nothing holds
  back first, then for the one seen last.
- `device-<id>.json` gets an optional field, still `version: 1`:
  `"uploads": { "hold": "wifi" | "driveFull" | "off" | "error" | null,
"background": true }`. `background` means the device also uploads with
  Readmax closed (part 3). Older versions ignore fields they do not know.
- A device writes the field after a book sync, only when it changed. Turning
  book sync off writes it once more, so others can say so. Being offline is
  not an error: the last hold stays.
- A device on an older version has no `uploads`. The text then says how that
  version works: with Readmax open.
- Names are read only while books wait. If they cannot be read, the text
  says "your phone" and book sync goes on.

## 2. What is not counted

A listed book with no copy in Drive is not counted when:

- its size is 0: there is no file to upload. An entry with no size at all
  still counts (size is optional in the list); or
- every device that lists it is gone.

**Gone** means: its files were removed from the account (Remove, in
Devices), or none of its files changed for 30 days. That is the rule that
already puts a device under Older devices (`OLD_AFTER_MS`).

A gone device's list is still read as before. Its books are not deletes,
nothing in Drive is trashed for it, and a copy that is in Drive still
downloads. Only the count changes.

**Coming back.** A device that runs but changes nothing would write nothing
and look gone. So each device rewrites its `device-<id>.json` when Drive's
copy is a week old. The first sync after a long break makes it count again.
Devices on older versions do not do this; they come back with their next
page turn or book.

## 3. Uploads with Readmax closed (Android)

|                    | Permission or notice                                                                                                                   | Fits?                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Foreground service | A notification while it runs, `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_DATA_SYNC`. Android 12+ refuses a start from the background | No                                                     |
| WorkManager        | No notice. Its manifest adds `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`                                               | Works, but brings a library and a database for one job |
| JobScheduler       | No notice. `RECEIVE_BOOT_COMPLETED`, to survive a restart                                                                              | Yes                                                    |

JobScheduler is what WorkManager uses underneath on Android 6 and later
(from Android's docs, not measured here).

- **The page still decides.** Before it uploads, a book sync hands the job
  its list: account, folder, books. Rust takes file paths from the store,
  never from the page. The job makes no plan of its own and deletes nothing.
- **When.** On an unmetered network, or any network with "Use mobile data
  for books" on; not on a low battery. Android stops a job after about ten
  minutes; Drive's upload session is kept, so the next run carries on inside
  the same book.
- **The Google token.** The page is not needed: Play services'
  `getAuthorizationClient` also takes a plain `Context` and gives a token
  without a screen while the grant stands. If Google wants a screen, the job
  stops and the next opening of Readmax asks.
- **Never twice.** Uploads take turns through one lock, and each asks Drive
  for a copy with the same hash first.
- **The list goes first.** On Android the device's book list is published
  before the uploads, or other devices would not know the copies that arrive
  with Readmax closed. They find them at their 5 minute sync.
- **Stops.** Sign out, book sync off and an account switch empty the list.

Limits: Force stop in Android's settings also stops the job until Readmax is
opened. Some phone makers end background work early. The job cannot change
the hold in `device-<id>.json`, so other devices can show an old reason until
Readmax is opened on the phone.

## Direction per device (decided by the user 2026-12-22, built the same day)

Each row under Devices shows and sets that device's direction: Both ways (the default), Send only, Get only. Any device can set it for any other. The Direction setting under Advanced goes away.

**File.** `direction.json` stays the one file for the account. It gains `devices`, a map from device id to `send` or `get`; a device not in the map is Both ways. Removing a device removes its entry. Saving reads the file again first and changes one entry.

**Carrying over.** A file with only `main: X` reads as X = Send only and every other device known now = Get only. With `main: null`, all are Both ways. The first device to read it on 0.5.5 writes the map out once, so that a device that joins later starts with Both ways.

**Older versions.** They read `version: 1` and `main`, and ignore other fields (read in `parseMain`). So:

- When the map means the same as a main device (one Send only, all others Get only) or is empty, write version 1 with the matching `main`. Old phones keep working, with the same rule.
- For any other mix, write version 2. An old phone then stops syncing and says "Update Readmax before syncing". That is the safest way: it moves nothing. If it ignored the map, an old phone set to Get only would go on sending its changes and deletes to every device.

**Whose files count.** `openAccount` drops the files of devices set to Get only from the listing, as it does now for all but the main device. Their old files can still hold deletes.

**Get only, in the row.** "Books added or deleted on this device stay on it. With Both ways, books added go out and deleted ones come back." A Get only device never uploads and never trashes a copy.

**A change of direction deletes nothing by itself.** Each engine (books, places, settings) remembers the direction it last ran with. When that differs, it first protects what the old direction kept apart. This works at the device's next sync, so it also covers a device that was closed when another one changed its direction.

- **It only got.** Deletes made on it in the meantime are never sent. The books come back from the account, also when only this device had listed them. Deletes its own file in Drive already held were sent before, and stand. A book deleted again after the change goes everywhere.
- **It only sent.** Books others deleted in the meantime stay on it. Their entry gets a time 1 ms after that delete, so the usual "newest wins" brings them back on every device.
- A copy trashed in Drive before the change does not count as a delete after it.

Groups, tags and places follow the same rules. Other changes, such as a new theme, are no deletes and go out as usual.

**Send only next to Both ways.** With one main device nobody else could delete. In a mix, a Send only device could upload a book that a Both ways device trashes, in turns, for ever. So a Send only device reads the others' lists and leaves a newer change alone, without applying it.

**Not covered.** A device set to one way and back before it synced even once never ran that way, so its deletes from that time count as usual.

## The refused covers of 2026-12-21

No fix needed. That Readmax was started from inside the Claude app, where Windows gives it a private copy of `%LOCALAPPDATA%`. Tauri checks a cover's real path, which was under `Packages\Claude_*\LocalCache`, outside the allowed folder. The 12 refused covers are the 12 old ones in that copy. A normal start does not do this. A PC whose AppData is a link to another drive could see the same (assumed, not tested).
