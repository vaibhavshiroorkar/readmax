# Book sync: design note

"Requested 2026-12-15: books on both devices" in `docs/PENDING.md`. Status: approved by the user 2026-12-15, with the recommended answer to each question (see "Answers"). Built 2026-12-16, with the changes under "Built differently". Builds on [the position-sync design](2026-12-14-sync-design.md) and DECISIONS.md, "2026-12-12: sync research (M5)"; this note does not repeat them.

## Goal

The user asked for "Books on both devices", then: "everything should be seamless and same across devices". So: a book added on any device shows up on every other device signed in to the same Google account, with no pairing, no folder to pick and no button to press. The PC does not need to be on. Still free, still no Readmax server.

Success: on Windows and the emulator, signed in to one account, a book added on one device is in the other's library within a minute of opening the app there, opens at the same place, and a delete on one removes it from both.

Non-goals here: highlights and notes (M6), syncing with anything other than Google Drive, sharing books with other people.

## Where the book files live

Criteria, set before the options, in order of weight:

1. **Seamless**: works anywhere, the other device need not be on, nothing to set up after sign-in.
2. **Free, no Readmax server.**
3. **The user can see and control the space it uses.** Google's free 15 GB is shared by Drive, Gmail and Photos (verified, [Google One help](https://support.google.com/googleone/answer/9312312)). A full account stops Gmail from receiving mail (assumed, Google's stated rule for a full account; not checked on that page), so hidden gigabytes are a real harm.
4. **No Google verification, no "unverified app" screen.**
5. **Books are not lost** when the user removes Readmax's access or uninstalls.
6. **Effort.**

| Option                                                                  | 1. Seamless                                                                                                                    | 2. Free                                           | 3. Visible space                                                                                                                                                                                      | 4. No verification                                                                                                        | 5. Not lost                                                                                       | 6. Effort                                                                         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A. Drive app-data folder (`drive.appdata`, the scope sync already has)  | Yes, and no new consent (verified: same token as position sync)                                                                | Yes, uses the user's 15 GB (verified, Google One) | No: hidden from the Drive interface (verified, [appdata guide](https://developers.google.com/workspace/drive/api/guides/appdata)); the consent text says "configuration data", not gigabytes of books | Yes, non-sensitive (verified, appdata guide)                                                                              | No: removing Readmax from the Google account deletes the folder (verified, appdata guide)         | Small: same API and token                                                         |
| B. A visible "Readmax" folder in My Drive (`drive.file`)                | Yes, after one extra consent when book sync turns on (assumed: incremental scopes work on both platforms; milestone B0 checks) | Yes, the user's 15 GB                             | Yes: an ordinary folder with sizes, which the user can also open in Drive on the web                                                                                                                  | Yes, non-sensitive (verified, [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)) | Yes: the files are the user's and stay after access is removed (assumed: ordinary My Drive files) | Medium: a second scope on Windows and Android, the consent screen in Google Cloud |
| C. Extend Share my library (Wi-Fi from the PC, `src-tauri/src/share/`)  | No: the PC must be on and on the same network, and the phone cannot share back (verified, the share design's non-goals)        | Yes, uses no cloud space                          | Not applicable                                                                                                                                                                                        | Yes                                                                                                                       | Yes, files stay on the devices                                                                    | Medium: a sync protocol on top of OPDS, Android as a server                       |
| D. Mix: B for storage, C as a fast path at home                         | Yes                                                                                                                            | Yes                                               | Yes                                                                                                                                                                                                   | Yes                                                                                                                       | Yes                                                                                               | Large: two transfer paths to build and test                                       |
| E. Simplest: no file sync; Account names the books the other device has | No: the user still copies files by hand                                                                                        | Yes                                               | Not applicable                                                                                                                                                                                        | Yes                                                                                                                       | Yes                                                                                               | Small                                                                             |

One trap in B (verified, Drive scopes page): `drive.file` sees only files Readmax created or the user opened with Readmax. A book the user drops into the Readmax folder through the Drive website stays invisible to Readmax. The folder's description and the Account page say "Add books in Readmax; this folder is where Readmax keeps their copies".

Prior art:

- **Readest** stores books in its own cloud: 500 MB free, paid plans above that (assumed, a developer's 2025 Reddit reply). Readmax has no server and wants no bills, so it uses the user's own Drive.
- **Librera** syncs positions and settings through Drive; book files go through a separate per-book Sync action or a folder another app syncs (assumed, [Librera FAQ](https://librera.mobi/faq/setting-up-synchronization)). Not seamless.
- **KOReader** has KOSync for positions and cloud plugins for manual downloads (DECISIONS, 2026-12-12). Not seamless.

**Pick: B**, book files in a visible "Readmax" folder in My Drive through `drive.file`. It is the only option that meets criteria 1, 3 and 5 together.

**Runner-up: A.** It saves one consent screen and some work, but it hides gigabytes inside a space shared with Gmail and loses every cloud copy when the user removes Readmax's access.

**Would change it:** Android's `AuthorizationClient` cannot add `drive.file` to an existing grant without signing out (B0), or the user prefers no visible folder.

## What goes where

- **Book files**: one copy per book in `My Drive/Readmax`, under the book's own file name. Each file carries `appProperties.hash` (the partial MD5) so Readmax finds a book in Drive by its hash, whatever the name.
- **The library list**: one file per device in the hidden app-data folder, `library-<device>.json`, next to `positions-<device>.json`. Only its device writes it (the one-writer rule of position sync). Each entry is a book this device added or deleted: hash, title, author, format, size, the Drive file id, and `updatedAt`. The shared library is the union of every device's list, newest `updatedAt` per hash winning, as for positions.
- **Covers**: not uploaded. A device draws its cover once the file is downloaded; until then the tile shows title and author.

Later milestones put groups, tags, hand order and title edits into the same list file (see "Everything the same").

## How a downloaded book gets the same hash

Book identity is the partial MD5 of the file bytes (`src-tauri/src/books/hash.rs`). Readmax uploads the file's bytes as they are and downloads them as they are, so the copy hashes the same. Readmax never rewrites a book file: title and author edits live in SQLite (`set_book_meta`, verified by reading the code).

Checks so a damaged copy never enters the library:

- **Upload**: Readmax computes the full MD5 while it streams the file, and compares it with Drive's `md5Checksum` when the upload ends (verified, [files resource](https://developers.google.com/workspace/drive/api/reference/rest/v3/files)). A mismatch deletes the Drive copy and retries once.
- **Download**: the file streams to `<hash>.part`. It is renamed and imported only when its MD5 matches `md5Checksum` and its partial MD5 matches the list entry's hash. Otherwise it is deleted and retried once, then shown as "Could not download".

## Large files and partial transfers

- **Uploads are resumable** (verified, [manage uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads)): 8 MiB chunks (a multiple of the required 256 KiB). The session URI and the bytes sent are saved in SQLite, so an upload cut off by a closed app or a lost network resumes at the next start. Drive keeps a session for a week; after that (HTTP 404) the upload starts again.
- **A half-uploaded book is never in the list.** The list entry is written only after the upload completes and the checksum matches, so no device tries to download a partial file.
- **Downloads resume** with an HTTP `Range` request from the size of the `.part` file (verified that Drive supports Range, [manage downloads](https://developers.google.com/workspace/drive/api/guides/manage-downloads)). The scanner skips `.part` files.
- **Size**: Drive takes files up to 5 TB (verified, [limits](https://developers.google.com/workspace/drive/api/guides/limits)), so a 500 MB comic is fine. One transfer at a time per direction, so a large book does not starve page turns of bandwidth.
- **Rust moves the bytes**, not the page. A 500 MB file must not pass through the WebView. Rust gets the access token from the same native code that holds it today.
- **Android in the background**: transfers run while the app process lives. If Android stops it, they resume at the next start. A WorkManager job is a later improvement, not part of this note.

## Main folder (addition, 2026-12-16)

The user asked: "Add option for main folder, this is the folder where all the books will be stored, synced, downloaded, etc". It replaces the per-platform download places this note first named (`Documents\Readmax` on Windows, app storage on Android). Status: approved by the user 2026-12-16, with the two answers below.

Today Online library and the Internet tab already share one save folder: the last one picked, else the first library folder, kept in `localStorage` (`src/catalog/useSaveFolder.ts`, verified). The main folder makes that a real setting.

- **Setting:** Settings, Folders and rules, "Main folder", on Windows and Android. It is always one of the library's folders, so its books show in the library like any other. It lives in the app settings in Rust (not `localStorage`), because the sync engine in Rust needs it.
- **What goes there:** Online library downloads, Internet tab downloads, books from Share my library (the phone gets them through Online library), and books that sync brings from another device. The per-download folder choice in Online library and the Internet tab goes away; the save line names the main folder and links to the setting.
- **Synced books** land in the main folder's top level under their own file name. A name already taken gets " (2)". Book sync still uploads every book in the library, not only the main folder's.
- **Existing users:** the main folder starts as today's save folder, so nothing moves and nothing changes for them. On Android, a folder added before 0.4.13 has read access only (verified, `catalog_allow_writes`); the first save there opens the folder picker to allow writing, as downloads already do.
- **New users:** the first library folder they add becomes the main folder. On Windows, with no folder yet, the first save creates `Documents\Readmax` and adds it. On Android, Readmax cannot create a shared folder without the picker (SAF), so the first save asks the user to pick one; the picker asks for write access.
- **Changing it:** books stay where they are, and only new books go to the new folder. The old folder stays in the library. Moving files is slow on Android (copy and delete through SAF) and can fail halfway on a large library. Book identity is the content hash, so moving would change nothing for places or sync anyway.
- **Removing the main folder from the library:** the next folder in the list becomes main, and Settings says so.
- **Open a file** (a book from outside the library) copies the book into the main folder, so it stays in the library and syncs. The original stays where it was. A book already in the library (same hash) is not copied again.

Answers (2026-12-16): books stay where they are when the main folder changes; Open a file copies into the main folder. Both were the recommended choices.

## Deletes

Readmax's Delete already removes a book from the library and keeps the files on disk, with a `deleted_books` record so a rescan does not bring it back (`delete_book` in `src-tauri/src/library/commands.rs`, verified). Book sync extends this:

- A delete on any device writes a "deleted" entry to that device's list.
- Every other device then removes the book from its library the same way. It also deletes the copy that sync downloaded into its own folder. Files the user put in their own folders stay on disk, as with a local delete today.
- The Drive copy goes to Drive's trash, where the user can restore it for 30 days (assumed, Drive's standard trash).
- Adding the book again (a rescan or a new import) writes a newer "present" entry, which wins over the delete everywhere.
- A book the user trashes in Drive on the web counts as a delete in Readmax, with the same rules. Uploading it again would undo the user's choice and take back the space they freed.

## First run with an existing library

Each device uploads the books Drive does not have yet. A book already in Drive (same hash) is not uploaded again, so a book on both devices costs one upload.

Before the first upload, the Account page shows the cost and asks once:

```
Sync books
312 books, 4.2 GB, go to a Readmax folder in your Google Drive.
You have 9.1 GB free. Gmail and Photos use the same space.
[Sync books]  [Choose folders]  [Not now]
```

- Free space comes from Drive's `about.get` `storageQuota` (assumed allowed under `drive.file`; checked in B1).
- Order: books opened in the last month first, then smallest first, so the books the user reads arrive first.
- Cost: no new hashing (the library already has every hash). Each file is read once to upload it. At a 10 Mbit/s upload, 4.2 GB takes about an hour (arithmetic).
- Readmax stops uploading when Drive's free space would fall under 1 GB, and says "Google Drive is almost full: 40 books not synced". Drive's `storageQuotaExceeded` already shows "Google Drive is full".
- Choose folders lets the user leave a folder out, for example a large comics folder.

## Mobile data

- **Positions** sync on any network, as now: a few KB.
- **Uploads and background downloads on Android wait for an unmetered network** (Wi-Fi), using Android's `isActiveNetworkMetered` (assumed: a new call in the Kotlin plugin).
- **Opening a book that is not downloaded yet** downloads it on any network. On mobile data it asks first when the book is over 50 MB: "This book is 180 MB. Download on mobile data?"
- Setting under Account: "Use mobile data for books": Ask (default), Always, Never.
- **Phone storage**: on Wi-Fi Android downloads every book while the phone keeps 2 GB free. Past that, books stay in Drive and download when opened. The tile shows a cloud mark and the size.

## Everything the same

The user wants "everything ... same across devices". This note builds books first, then puts the rest of the library into the same per-device list file:

- **Book sync (B0 to B6)**: books, deletes, title and author edits.
- **Library sync (L1 to L2)**: groups and their order, tags, hand order of books, custom covers.
- **Not synced, by design so far**: reader settings (font, size, margins, theme). A phone and a PC differ in screen size. Question 3 below asks whether that should change.

## Everything 1:1 (addition, 2026-12-17)

The user: "everything should sync 1:1 and seamless preferably across all devices through the google login and gdrive for now". Approved 2026-12-17 with the answers below. Google Drive stays the only provider for now.

Every piece of state the app keeps (read from the code: `localStorage` keys and SQLite tables, 2026-12-17):

| State                                             | Kept in                                                              | Syncs?               | Since     |
| ------------------------------------------------- | -------------------------------------------------------------------- | -------------------- | --------- |
| Reading places                                    | SQLite `positions`                                                   | Yes                  | 0.4.28    |
| Books, deletes                                    | SQLite `books`, `deleted_books`                                      | Yes                  | 0.4.32    |
| Places (sub-libraries)                            | `places.ts`                                                          | Yes                  | 0.4.33    |
| Groups and their order, tags, hand order of books | SQLite `shelves`, `shelf_books`, `book_tags`; `readmax.libraryOrder` | Yes                  | L1, below |
| Reader settings of taste (below)                  | `readmax.readerSettings.v2`                                          | Yes (was per device) | L1        |
| App look, library sort and section-by             | `readmax.look`, `readmax.librarySort.v2`, `readmax.sectionBy`        | Yes                  | L1        |
| Online library sources, Internet tab sites        | `readmax.catalogs.v1`, `readmax.internet.sites.v1`                   | Yes                  | L1        |
| Custom covers                                     | cover files                                                          | Not yet              | L2        |
| Highlights and notes                              | not built (M6)                                                       | When built           | M6        |

Stays per device, because it cannot mean the same thing on two devices:

- Library folders, their rules and the main folder: `C:\Books` does not exist on a phone, where a folder is an Android tree URI.
- Sync switches, this device's id, the debug folder, transfers in flight.
- Reader settings that fit the screen or the hardware: text size, margins, page width, page fit, paginated or scrolled, tap zones, volume keys, e-ink mode and its refresh, animations, keep awake. The user: "i dont think users will carry like font size the same for pc and mobile".

Reader settings that sync are matters of taste: theme, font, font weight, line height, justify, hyphenation, indent, paragraph spacing, word and letter spacing, and the status bar items.

How it works (`src/sync/settingsSync.ts`, `registers.ts`):

- Each device writes `settings-<device>.json` in the app-data folder: a flat map of keys (`reader.font`, `group.fiction`, `member.fiction|<hash>`, `tag.<hash>|<tag>`, `site.<id>`), each with a value and the time it changed. A removed group or tag keeps its key with no value, so the removal travels too.
- Merging keeps the newest value per key, so a theme changed on the phone and a group made on the PC both survive. A tie goes to the larger value, so every device picks the same one.
- A change is found by comparing what the device holds now with what it held right after the last sync. A value this version cannot apply (a theme from a newer Readmax) is therefore never sent back as a change.
- The first device to sync settings sets them. A device that joins later stamps its own values 0, so its defaults never override the others.
- A group's books and a book's tags wait while the book is not on that device yet; they apply once book sync brings it.
- Runs in the same sync as places and positions, after them, and 5 s after a change here. Screens that hold a copy (the reader, Settings, the library, Online library, Internet) read it again when a sync changed it.
- Its own file, not the book list: an older Readmax, which reads only the files it knows, keeps syncing the rest.

Sync direction (the user, 2026-12-17): "by default we should keep two way, additions are allowed on either sides but deletion will apply to both". That is how it works.

### Direction

Account > Advanced sets the direction for all updated devices signed in to the same Google account.
The Sync, Books and Progress switches still control what each device syncs.

- **Both ways** is the default. Changes and deletes travel in both directions.
- **Main device** sends changes and deletes from one device. The other devices only read that device's lists. Local edits stay local until both ways resumes or the user picks a new main device.

Each round reads `direction.json` in Drive's app-data folder before moving any data.
This file is separate from settings so a receiver can change the rule even with progress sync off.
Only an explicit change writes this file. If two devices create it together, the newest Drive modification time wins.
An unreadable rule stops the round. A missing rule means both ways. Updated devices ignore the old local direction.
Older versions continue using their local setting until updated.

A sender publishes its list after uploading the files. A receiver retries if an older sender lists a book early.
The Account page shows how many books are waiting. New titles sync as `title.<hash>` with the other library settings.

Answers (2026-12-17): reader settings split as above (the user's choice; the note had proposed all 1:1); settings and organization before book files (book files had already shipped in 0.4.32 from another session, so L1 came next); the Google project is In production and has `drive.file`.

## Privacy policy

The policy in readmax-releases (`docs/privacy.html`) says today: "Readmax does not put book files, titles, notes or settings in your Drive", and that Readmax asks for one permission. Both become false. The new text says:

- Readmax asks for a second permission when the user turns book sync on: the files Readmax creates in your Drive (`drive.file`). It cannot see other files.
- What is stored: copies of your book files in a visible "Readmax" folder in your Drive; in the hidden app-data folder, a list of your books per device (title, author, format, size, fingerprint) and, later, groups and tags.
- Removing it: delete the Readmax folder in Drive. Removing Readmax from your Google account deletes the hidden folder but not the visible one.
- It still goes from your device straight to Google, never to the developer, and the Limited Use paragraph stays.

The Google Cloud consent screen also needs `drive.file` added to its scopes (the user, once, in the Cloud console). It is non-sensitive, so no verification (verified, Drive scopes page).

## Risks

- **Incremental consent (unknown).** Whether Android adds `drive.file` to the existing grant with one screen. B0 tests it first; if it fails, option A is the fallback.
- **Partial-hash collision (assumed rare).** Two editions that differ only outside the sampled bytes share a hash. The library already treats them as one book; sync uploads whichever it meets first.
- **Two devices upload the same new book at once.** Both see no copy and both upload. The next sync keeps the older Drive file and trashes the newer one.
- **The user edits the Readmax folder on the web.** A trashed book is a delete (see Deletes); a renamed or moved file still matches by `appProperties.hash`; a book added there is invisible (the `drive.file` trap above).

## Milestones

Each ends with a test build, checked on the emulator and on Windows.

- **B0 Second scope.** Ask for `drive.file` on both platforms when book sync turns on; the user adds the scope in Google Cloud. Done when both platforms hold a token with both scopes.
- **B1 Drive transfer in Rust.** Resumable upload, Range download, checksum checks, the `sync_transfers` table. Tested against a local fake of the Drive API, including a cut in the middle of each.
- **B2 Library list.** `library-<device>.json`: write, merge by newest `updatedAt`, apply adds and deletes. Unit tests with two devices.
- **M1 Main folder.** The setting in Rust, existing users keep today's save folder, Online library, the Internet tab and Share my library save there, Windows creates `Documents\Readmax` when there is none.
- **B3 Engine.** Upload new books, download missing ones into the main folder, deletes.
- **B4 Account page.** The first-run prompt, Choose folders, progress ("Uploading 12 of 312"), errors, the mobile-data setting.
- **B5 Library.** Cloud mark and size on tiles not downloaded yet; opening one downloads it with progress.
- **B6 Release.** Privacy policy first, then the release.
- **L1 Groups, tags and hand order** in the list file.
- **L2 Custom covers**, uploaded to the app-data folder.

## Answers (2026-12-15)

The user approved the note and picked the recommended answer each time:

1. Books live in a visible Readmax folder in My Drive (`drive.file`), not the hidden app-data folder.
2. The phone downloads every book on Wi-Fi while it keeps 2 GB free; past that, a book downloads when opened.
3. Reader settings (font, size, margins, theme) stay per device.
4. A delete on one device deletes everywhere; the Drive copy goes to Drive's trash.

## Built differently (2026-12-16)

- **Not built yet: cloud tiles (B5) and Choose folders.** A book waiting in Drive (no Wi-Fi, or the phone low on space) is counted on the Account page instead of showing as a tile; every library folder syncs. Both moved to PENDING.
- **Upload order:** smallest first, not "opened in the last month first": the sync list carries no open dates.
- **A download carries the time of the entry it was made for**, not the time it arrived (`readmax.books.origins`). Otherwise a book still on its way would outrank a delete made on another device meanwhile and bring the book back everywhere.
- **A delete in Drive on the web** is seen as a copy this device saw alive that is now trashed or gone, with no delete in any device's list (Readmax's own trash always has one).
- **The permission check** is the first call that needs `drive.file` (finding or making the Readmax folder): Drive's refusal says to turn book sync off and on again. No separate token check.
- **Windows makes `Documents\Readmax`** when Online library or the Internet tab opens with no folder at all, not at the first save: the screen has to name the folder it saves to.
- **The main folder is a setting in the database** (`settings.main_folder`), so Rust has it without the page. The old download folder (`readmax.catalogs.folder` in the page's storage) is adopted once.
- **Synced copies** are remembered per book with their folder (`synced_books`, migration 11), so a delete from another device removes only what sync downloaded.
- **When book sync runs:** at launch, when the app comes back, on Sync books now, and 3 s after a scan adds books or a book is deleted here. Without the last one, a book added on the PC waited until the PC app went to the back and returned.

## Checked against the real Drive (2026-12-16)

On the emulator (debug APK) and Windows, signed in to the user's account, with the user's OK:

- Verified: the `drive.file` consent asks only for that scope ("Readmax already has some access"), then sync copies the 13 test books (599,711 bytes) into `My Drive/Readmax`. Drive's hash and size of each copy match the library; `library-<device>.json` lists 13 entries.
- Verified: a delete in Readmax trashes the Drive copy and marks the entry deleted.
- Verified: a newer entry from a second device (a fake `library-fake-pc-test.json`, with the Drive copy restored) brings the book back: downloaded into the main folder, checked, in the library. The next run writes this device's entry with the remote time.
- Verified: trashing a copy through the Drive API, as the website does, deletes the book on the phone and records the delete.
- Verified: Windows (debug build, own data folder, main folder in a scratch folder) asks Google for `drive.file` in the browser; the token then holds both scopes. It finds the same Readmax folder (no second one) and downloads all 12 books, 598,009 bytes, each checked against its hash.
- Verified: "Remove book" on Windows starts book sync by itself about 9 s later (the 3 s trigger), and the phone's next sync removes that book.
- Verified: the Windows transfer code (reqwest) against the real Drive: `real_drive_round_trip`, an ignored test that uploads 9 MiB in two chunks, resumes a half-done download with a Range request, compares the bytes and deletes the file.
