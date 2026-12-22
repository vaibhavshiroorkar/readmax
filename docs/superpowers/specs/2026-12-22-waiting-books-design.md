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
