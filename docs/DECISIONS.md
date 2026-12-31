# Decisions

Dated, newest last. Each entry says what was decided, why, and what would change it.

## 2026-12-10: Build a new app instead of forking Readest

Readmax is a new codebase on Tauri 2, with foliate-js (MIT) for EPUB and CBZ and PDF.js (Apache-2.0) for PDF.

- **Why:** the library and free sync are what set Readmax apart, so they should be designed from scratch. Forking [Readest](https://github.com/readest/readest) would lock the app into AGPL-3.0 (verified, its README).
- **Runner-up:** fork Readest. It already has a working modern reader.
- **Rejected:** Kotlin Compose Multiplatform. It feels most native on Android, but it has no good EPUB engine on Windows (assumed).
- **Would change it:** if the M1 spike shows the WebView is too slow on e-ink.

## 2026-12-10: Where Readmax competes

Competitor research found four gaps (full research in [COMPETITORS.md](COMPETITORS.md)):

1. **Free sync through the user's own cloud.** Android readers sync only Android to Android. Readest charges $4.99/mo or more to use your own cloud (verified, [readest.com/pricing](https://readest.com/pricing)).
2. **A library that copes with a messy phone.** Common failures elsewhere: junk files from blind scans, ghost entries, wrong series, no exclude rules (verified, [MobileRead](https://www.mobileread.com/forums/showthread.php?t=352419)).
3. **Comics done properly.** foliate-js has basic CBZ only: no webtoon mode, no ComicInfo.xml, no CBR (verified, [comic-book.js](https://github.com/johnfactotum/foliate-js/blob/main/comic-book.js)).
4. **E-ink from day one.** Readest only started its e-ink work in Sep 2026 (verified, [releases](https://github.com/readest/readest/releases)).

Readest ships every 2 to 3 weeks, so Readmax stays focused on these gaps rather than matching it feature for feature.

## 2026-12-10: Frontend is React + Vite + TypeScript

- **Why:** it has the largest ecosystem, and foliate-js works with any framework.
- **Runner-up:** Svelte, for a smaller bundle.
- **Would change it:** if the M1 measurements show bundle or render cost matters on e-ink.

## 2026-12-10: Books are identified by content hash, not path

Readmax uses a partial MD5 of the file content, the same scheme as KOReader.

- **Why:** Moon+, Librera and ReadEra match books by filename, and their sync breaks when names or paths differ (verified, [Librera](https://librera.mobi/what-is-new/8.1/), [MobileRead](https://www.mobileread.com/forums/showthread.php?t=357653)).
- **Bonus:** using KOReader's scheme leaves room for KOSync compatibility later (verified, [koreader-sync-server](https://github.com/koreader/koreader-sync-server)).

## 2026-12-10: Sync design

- **Storage:** the user's Google Drive app-data folder.
  - It costs nothing for us or the user.
  - Its limit is 325k quota units per user per minute, far above need (verified, [Drive limits](https://developers.google.com/workspace/drive/api/guides/limits)).
  - The data counts against the user's 15 GB Drive quota. If that is full, writes fail and the app shows an error.
- **Change logs:** each device writes only its own append-only change log. Other devices read and merge it. With one writer per file, there are no cloud write conflicts.
- **Positions:**
  - The newest position wins, with a prompt when the jump is large.
  - "Furthest wins" blocks rereading. Readest's sync server works that way (verified, [Readest wiki](https://github.com/readest/readest/wiki/Sync-with-Koreader-devices)). **False** for KOSync, as this line first said: see the 2026-12-12 sync research entry.
  - A position is saved on user page turns only. Saving on every reflow let stale devices overwrite newer progress in epub.js-based apps (verified, snippet, [PR](https://github.com/mariusq/tmw-lib-reader/pull/1)).
- **Locator:**
  - EPUB: CFI, percentage and a short text snippet.
  - PDF and comics: page index and page count.
  - Every locator also records the time and the device.

## 2026-12-10: Android uses the Storage Access Framework, not all-files access

- **Why:** Play policy does not list ebook readers as allowed to use all-files access (verified, [Play policy](https://support.google.com/googleplay/android-developer/answer/10467955)). The folder picker also enforces "scan only folders the user chose".
- **Cost:** SAF listing is slow, about 45 s for 1,000 files on an older phone (verified, snippet, [CommonsWare](https://commonsware.com/blog/2019/12/14/scoped-storage-stories-listfiles-woe.html)). Scans run in the background, keep an index and rescan only what changed. M1 measures this.

## 2026-12-10: Dependencies stay permissively licensed

- **Allowed:** MIT, Apache and BSD.
- **Avoided:**
  - MuPDF, which is AGPL or paid.
  - The RARLAB UnRAR source, which is not free software and conflicts with the GPL (verified, [SPDX](https://spdx.org/licenses/UnRAR.html)).
- **Later:** the app's own license is chosen before the public release.

## 2026-12-11: CI runs on Windows only

GitHub Actions runs `scripts/ci_local.sh` on `windows-latest`.

- **Why:** Windows is the main desktop target, and its runner already has WebView2, so no Linux system packages are needed.
- **Later:** an Android build job gets added in M4.

## 2026-12-11: M1 measurements: the stack is a go on Windows, provisional on Android

The benchmark book is generated by `scripts/bench/` (30 chapters of 4,000 words, fixed seed). Each run turns 200 pages forward.

- **Layout:** time from `next()` to the foliate-js `relocate` event. This is the reader's own work.
- **Paint:** time from `next()` to the second animation frame after that. It can never be shorter than one frame, so read it against the frame time.

| Device                                                        | Open   | Layout median / p95 | Paint median / p95 | Frame   | Label    |
| ------------------------------------------------------------- | ------ | ------------------- | ------------------ | ------- | -------- |
| Windows PC, WebView2 (Chrome 158), 1200 x 800, 180 Hz         | 105 ms | 0.6 / 0.9 ms        | 4.6 / 7.7 ms       | 5.6 ms  | Verified |
| Android emulator, x86_64, API 37, WebView (Chrome 158), 60 Hz | 378 ms | 6.4 / 16.2 ms       | 33.5 / 55.2 ms     | 16.7 ms | Verified |
| The user's phone                                              | -      | -                   | -                  | -       | Unknown  |
| E-ink device                                                  | -      | -                   | -                  | -       | Unknown  |

The emulator runs on the PC's CPU, so it shows the Android build works, not how fast a phone is. An earlier Windows run reported a 5.5 ms page turn: that number was the 180 Hz frame clock, not the reader. The layout column fixes this.

Folder scan on the emulator: a tree of 500 files in 60 folders (`scripts/bench/push-scan-folder.sh`), walked 3 times with each method, alternating which goes first.

| Method                                     | Median   | Range            | Label    |
| ------------------------------------------ | -------- | ---------------- | -------- |
| `DocumentFile.listFiles()`                 | 4,113 ms | 3,615 - 4,506 ms | Verified |
| `DocumentsContract` child-document queries | 1,190 ms | 1,043 - 1,468 ms | Verified |

Both methods counted 500 files and 60 folders.

- **Decision:** the stack is a go on Windows. Android is a provisional go: layout stays well under one frame on the emulator. No phone was at hand when M1 closed, so the phone and e-ink runs open M4. M2 and M3 are Windows work and do not depend on them.
- **Decision:** the scanner uses `DocumentsContract` queries. They are 3.5 times faster than `DocumentFile` on the same tree.
- **Consequence:** even the fast method costs about 2.4 ms per file on the emulator, so a 5,000-file folder takes around 12 s. Scans run in the background and keep an index. Rescans skip folders whose last-modified time did not change. Assumed: SAF reports folder last-modified times reliably. M4 checks this.
- **Seen on the emulator:** the system folder picker refuses the storage root ("Can't use this folder"). Users must pick real folders, which suits the "scan only what the user chose" rule.

## 2026-12-11: M2 reader design

- **Rust reads books by hash, never by a path from the page.** The file dialog runs in Rust, and Rust records the picked path in SQLite. The page asks for a book by its hash. foliate-js renders books in iframes that must allow scripts (a WebKit bug), so if a book script ever ran, it still could not ask Rust for other files.
- **SQLite now, through rusqlite with bundled SQLite.** M3 needs it for the library anyway. Schema changes are numbered migrations tracked by `PRAGMA user_version`.
- **Positions are saved only for the reader's own moves.** foliate-js tags each move with a reason. Readmax saves on page turns, scrolls and contents jumps, and ignores re-layout ("anchor") and text selection. Opening a book and changing the font never write a position. This avoids the sync trap where a device that only opened a book overwrites newer progress.
- **Reader settings are per device, in localStorage.** A phone and a PC want different fonts and margins, so they are not synced.
- **PDF.js files are served from `public/pdfjs/`.** foliate-js locates them with a `new URL()` pattern that Vite cannot bundle. `scripts/lib/foliatePatches.ts` rewrites that one line at build time, and fails the build if foliate-js changes it.
- **The CSP allows scripts only from the app itself (`script-src 'self'`).** Verified 2026-12-11 in an embedded debug build: a test EPUB's inline script, external script, `onerror` handler and `javascript:` link were all blocked, while EPUB, PDF and CBZ still rendered. False in dev: `tauri dev` does not apply the CSP, and the `onerror` handler ran there.

## 2026-12-11: auto-update on Windows and Android

- **Replaced 2026-12-17** ("releases move into readmax"): the source is public now, so releases live in readmax itself.
- **Update files live in a public repo, [readmax-releases](https://github.com/vaibhavshiroorkar/readmax-releases); the source stays private.** An installed app cannot read a private repo without a token inside it, and anyone with the installer could pull that token out. User choice, 2026-12-11.
- **Windows uses the Tauri updater.** It reads `latest.json` from the latest release, checks the minisign signature, and runs the NSIS installer in passive mode. NSIS installs per user, so updates need no admin prompt.
- **Android uses Obtainium, not an in-app updater.** The Tauri updater plugin supports desktop only (verified: its README marks Android and iOS unsupported). Obtainium watches GitHub releases and installs new APKs. The Play Store would cost a $25 fee. User choice, 2026-12-11.
- **CI builds and signs; publishing is a local step.** Replaced 2026-12-17: CI publishes with `GITHUB_TOKEN`. Writing to another repo from Actions needs a token in a secret. `npm run release:publish` uses the local `gh` login instead. Runner-up: a fine-grained token scoped to readmax-releases, which would make releases fully automatic. Switch if the manual step becomes a chore.
- **Cost.** The repo is private, so Actions draws on the free $12 a month (verified 2026-12-11, GitHub billing docs: Windows $0.010 and Linux $0.006 a minute). A release costs about 15 Windows and 10 Linux minutes, roughly $0.21 (assumed from build times). When the allowance runs out, jobs are blocked until the next month: nothing is charged without a payment method.
- **The Android APK is arm64 only,** to keep it small. Assumed to cover all of the user's devices.

## 2026-12-11: M3 library design

- **Schema v2 splits books from files.** A book is a content hash; a file is a path that holds one. Two paths with the same hash are duplicates (`copies > 1`), a book whose paths are all gone is missing (`copies = 0`), and moving a file keeps its position. Books with no file and no position, shelf or tag are pruned after each scan; the rest stay, flagged missing, until the user removes them.
- **The database is copied before each schema upgrade** (`readmax.db.v1.bak`, written with `VACUUM INTO`). During M3 testing a dev database lost all its books at schema v1, in a commit before the v2 migration ran. The cause is unknown: no code in any commit deletes books under v1, and replaying the migration on a copy of the same file kept every row (Rust and Node SQLite, 5 books, 3 positions). The backup makes a repeat recoverable.
- **Exclude rules use gitignore syntax** (the `ignore` crate), in the global rules and in a `.readmaxignore` file per folder. People already know the syntax, and `!pattern` gives a way back in. Defaults skip hidden folders, `Android/`, `WhatsApp/`, `Telegram/`, invoices and receipts.
- **The PDF size rule runs in the walk; the page-count rule runs during import.** Size comes free from the directory listing, so the preview can show it. Page count needs the PDF opened, so it happens once at import, and rejected files are remembered by size and modified time so rescans skip them. PDFs over 64 MB skip the page check, because `lopdf` reads the whole file to find the page count.
- **Series guesses, in order:** EPUB3 collection, Calibre series, ComicInfo.xml, then two or more files in one folder that share a name apart from a trailing number, then a folder where every book starts with a number. The filename rule comes before the folder rule: "Saga 01.cbz" inside "Comics" belongs to "Saga", not "Comics". A series the user sets is never overwritten; guesses are recomputed on every scan.
- **Folders may not overlap.** Adding a folder inside or above one already in the library is refused, so a file is never owned by two folders.
- **One background scan thread with a job queue.** Jobs for the same folder merge, and a "scan all" swallows the rest. Folder watching uses `notify` with a 3 s debounce (verified in the app: a dropped EPUB appeared about 2.9 s later). Windows only for now; Android scanning is M4.
- **Covers are JPEG thumbnails served through Tauri's asset protocol.** Readmax caches generated art and keeps custom thumbnails in the app's data folder. The WebView renders the first PDF page and supplies a fallback for EPUB and CBZ images the native decoder cannot read. Rendering a cover leaves the book's last-read date alone. Rust checks that the hash belongs to a library book before writing a cover.
- **Filtering, sorting and grouping run in the page,** over the full list from one query. A personal library is a few thousand books at most, so a list in memory is simpler than paging through SQL.

## 2026-12-11: positioning and UI direction, after a market check

Sources and install figures are in [COMPETITORS.md](COMPETITORS.md), "Who is popular".

- **Target: the best reader for books you own, on Android and Windows, with sync that works.** The Android app to beat is ReadEra (50M+ installs, 4.86), not Moon+ (10M+, about 3.6). ReadEra has no live cross-device sync and no PC app; Moon+ users mostly complain about sync. So sync (M5) is the wedge, with "latest position wins", never "furthest page wins".
- **No built-in Anna's Archive or Z-Library access.** Declined: it carries legal risk and invites Play Store and GitHub takedowns. Readmax stays neutral about where books come from. OPDS catalogs (after 1.0) cover legal sources such as Project Gutenberg and Standard Ebooks.
- **The library home never shows promotions.** Your books come first. Critics fault the Kindle home screen for the opposite.
- **No skeuomorphic wooden shelves.** A University of Waikato study found the bookshelf metaphor does not serve ebook users. The look comes from covers and typography.
- **Every sidebar and toolbar icon carries a text label.** In a Libby usability test people misread bare icons.
- **E-ink restraint (no shadows, no motion) belongs to e-ink mode only.** The M3 library used it everywhere, and it read as raw on an LCD. The default theme gets layered surfaces, real hover, pressed and focus states, and a warmer accent; e-ink mode (M4) strips them back.

## 2026-12-11: library look (0.4.2)

- **One shared look on every platform for now,** with Segoe UI Variable first in the font stack so Windows feels at home. Whether Android gets a Material-style skin is decided in M4, when the app first runs there (research item in PENDING.md).
- **Warm brass accent on neutral surfaces** (`#D9A85C` dark, `#8A5A12` light). The accent marks only the current item, progress and the main action. The page stays a neutral gray, not cream, so the warmth comes from the accent and the covers.
- **Surfaces get lighter as they rise:** page, then sidebar, then drawer and dialogs. Raised surfaces cast a shadow in the LCD theme; e-ink mode (M4) drops shadows and motion.
- **Missing books leave "Continue reading".** A book whose file is gone cannot be continued; it shows under "Missing files" instead.

## 2026-12-12: sync research (M5)

The plan holds: sync through a hidden folder in the user's own Google Drive, free, with no Readmax server.

**Can a solo developer ship it free, with no scary consent screen? Yes.**

- `drive.appdata` is a **non-sensitive** scope (verified, [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)). An app that asks only for non-sensitive scopes does not have to pass Google's app verification (verified, [Google help](https://support.google.com/cloud/answer/13807380)). The "unverified app" warning and the lifetime cap of 100 users apply to sensitive and restricted scopes (verified, [Manage app audience](https://support.google.com/cloud/answer/15549945)).
- The full `drive` scope is **restricted** (verified, same scopes page). Readmax never asks for it.
- The Google Cloud project must be set to **In production**. In "Testing", consent lasts 7 days and only listed test users can sign in (verified, Manage app audience).
- The app-data folder is hidden from the Drive interface and from other apps; only Readmax reads it. Its files cannot be shared or trashed. Removing Readmax from the user's Drive settings deletes the folder (verified, [App data guide](https://developers.google.com/workspace/drive/api/guides/appdata)). No size limit is stated; the data counts against the user's 15 GB, and Readmax's few MB are harmless.

**Sign-in, per platform:**

- **Windows:** the system browser with a loopback redirect (`http://127.0.0.1:<port>`) and PKCE. Google keeps loopback for desktop clients and treats them as public clients; the desktop client secret ships in the app and is not a secret (verified, [OAuth for desktop apps](https://developers.google.com/identity/protocols/oauth2/native-app)). The refresh token goes into Windows Credential Manager.
- **Android:** Google's `AuthorizationClient` from Play services, called from our Kotlin plugin (verified, [Authorize access](https://developer.android.com/identity/authorization)). It returns an access token, and asking again returns a fresh one without a prompt once the user has agreed (assumed from the API's design; check on the emulator). So Android stores no refresh token at all. Google dropped loopback for Android clients (verified, loopback migration guide linked from the desktop page).
- Each platform needs its own OAuth client in one Cloud project: "Desktop app", and "Android" with the package name and the SHA-1 of the release signing key.

**Merge rules: newest page turn wins.**

- KOSync compares the server's timestamp with the local last page turn, not the position in the book. "Forward" means newer, which may be earlier in the book. Its defaults: ask before moving to a newer position, never move to an older one (verified, [kosync source](https://github.com/koreader/koreader/blob/master/plugins/kosync.koplugin/main.lua)).
- Readest's sync server never moves a device backwards in the book unless the user overrides it (verified, Readest wiki). That is the "furthest wins" rule that blocks rereading.
- Readmax follows KOSync: the newest page turn wins. It moves silently when the jump is small, and asks when the jump is large. A position only enters the log on a user page turn, never on reflow.
- Risk: a device clock that is wrong makes its page turns look newer or older than they are (assumed). Each change also records the device's sequence number, and the app warns when a device's clock is far from Google's `Date` header.
- Book identity stays the content hash. KOSync can identify a book by file name instead; that option is what breaks sync in other apps after a rename.

**What you do once (free):** create a Google Cloud project, set the consent screen to External and In production, add the `drive.appdata` scope, and create the two OAuth clients. Readmax ships the client IDs; they are public by design.

## 2026-12-12: own file picker on Android

- **"Open a file" uses the `library` plugin, not the dialog plugin, on Android.** The dialog plugin's grant ended when the app stopped (verified on the emulator: "Permission Denial ... requires ACTION_OPEN_DOCUMENT" after a restart). The plugin now opens `ACTION_OPEN_DOCUMENT` and keeps a read grant, as it does for folders. Windows keeps the dialog plugin.
- **The picker offers zip and generic binary files too.** Providers label CBZ files inconsistently; Rust rejects other formats by name.

## 2026-12-12: e-ink mode

- **A black flash stands in for a full refresh.** E-ink readers clear ghosting with a full panel refresh, which a WebView cannot ask for (the Onyx SDK can, but only on Boox, and it is a native dependency). A black frame for 120 ms makes any panel redraw every pixel. Assumed to work: not tried on a real device yet.
- **One switch, in the Theme sheet.** It turns all motion off app-wide (`html.eink`, read by `reducedMotion()`) and picks the Contrast theme. The theme stays a free choice after that.
- **No grays in the Contrast theme.** Pure black on white: an e-ink panel dithers grays, which blurs text.

## 2026-12-12: Android rescans

- **Rescan when the app comes back, not on a timer.** Android has no folder watcher that sees other apps' writes through the Storage Access Framework. Launch already queues a full scan; a return to the screen queues another, at most every 30 s so a trip to the file picker does not rescan.
- **No skip by folder time.** A folder's modified time changes only when its direct children change, so a book added to a subfolder would be missed. The scan already skips every file whose size and time match, so an unchanged folder costs one listing and no file reads.

## 2026-12-12: motion

- **Everything that appears also leaves with motion.** Sheets, the reader, its bars and the drawer's shade stay mounted for 0.18 s after they close (`usePresence`), so they slide or fade out instead of vanishing.
- **The library stays mounted under the reader.** Closing a book used to remount the library, which reloaded it and lost the scroll position.
- **Pages slide on turn** (foliate's `animated` attribute). It also lets a swipe drag the page. Reduced-motion settings turn all of this off; e-ink mode will too.
- **No edge swipe to open the drawer.** With Android's gesture navigation, a swipe from the left edge is the system Back gesture: on the emulator it left the app (verified, `navigation_mode` 2). The menu button opens the drawer; a drag closes it.

## 2026-12-12: monochrome look with sheets (0.4.7)

Replaces the brass accent and layered gray surfaces of 0.4.2. The user called 0.4.6 "very old school" and approved the mockup in [design/phone-ui-mockup.html](../design/phone-ui-mockup.html).

- **The interface is black, white and gray.** Color comes only from covers and the book's theme, so the books stand out and nothing competes with them.
- **System font for the interface (Roboto on Android, Segoe on Windows), Garamond in the book.** Serif headings in the interface read as dated.
- **Reader tools live in bottom sheets**, one per job (Contents, Text, Theme, Layout), each opened from a labeled tool in the bottom bar. On a wide screen the sheet floats as a card. One sheet at a time keeps the page visible.
- **Android back is a stack of layers.** Each open layer (sheet, reader, drawer, details, search) pushes a close action; Back runs the newest. The Tauri back listener is registered only while a layer is open, so with none open Android's own Back leaves the app.
- **The system bars take the page color**, set by the app's own plugin, since Android shows the content view's background behind them.
- **Hover styles apply only to devices that hover** (`@media (hover: hover)`), so a tap leaves no hover state behind.

## 2026-12-11: how Android reads book folders (M4)

Readmax extends its own Kotlin plugin. It lists one folder per call with `DocumentsContract` and hands Rust a file descriptor to read each file. The Rust scanner stays the same on both platforms.

Criteria, in order: scan speed on a big folder; allowed on Google Play; the rules can skip a folder (WhatsApp, Android/media) before it is listed; little upkeep.

| Option                                                                                                | Scan speed                                                                                                                                                             | Allowed on Play                                                                                                                    | Skips folders before listing         | Upkeep                                                                |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------- |
| Own plugin: `DocumentsContract` per folder, file descriptor reads                                     | 1,190 ms for 500 files on the emulator (verified, M1)                                                                                                                  | Yes (verified, SAF is the documented route)                                                                                        | Yes, Rust decides per folder         | About 200 lines of Kotlin we own                                      |
| [tauri-plugin-android-fs](https://docs.rs/crate/tauri-plugin-android-fs/latest) 31.0.1, MIT or Apache | Unknown                                                                                                                                                                | Yes                                                                                                                                | Yes, its `read_dir` lists one folder | High churn: 31 major versions since February 2025 (verified, docs.rs) |
| Official tauri-plugin-fs with `content://` paths                                                      | Opens single files through a file descriptor (verified, [source](https://docs.rs/crate/tauri-plugin-fs/2.5.1/source/src/android.rs)); listing a picked tree is Unknown | Yes                                                                                                                                | No                                   | Low                                                                   |
| All-files access and plain `std::fs` (the simplest)                                                   | Fastest; the Windows scanner runs as is (assumed)                                                                                                                      | No: the [Play policy](https://support.google.com/googleplay/android-developer/answer/10467955) names no reader use case (verified) | Yes                                  | None                                                                  |
| MediaStore index                                                                                      | Not possible: on Android 11+ other apps' documents need SAF (verified, [Android docs](https://developer.android.com/training/data-storage/shared/media))               | -                                                                                                                                  | -                                    | -                                                                     |

- **Pick:** our own plugin. It is already the fastest measured method, and a file descriptor is how the official plugin opens `content://` files too.
- **Runner-up:** tauri-plugin-android-fs, if our Kotlin grows past what it offers and its API settles.
- **Would change it:** a first scan of 1,000 files on the user's phone taking over 30 seconds.
- **Files are identified** by their document URI. The folder picker refuses the storage root and `Download` on Android 11+ (verified, [Android docs](https://developer.android.com/training/data-storage/shared/documents-files)), so users pick real book folders.
- **Persisted grants** are capped per app: 128, raised to 512 in Android 11 (assumed, a 2020 [CommonsWare post](https://commonsware.com/blog/2020/06/13/count-your-saf-uri-permission-grants.html)). One grant per folder keeps Readmax far below it.

## 2026-12-11: phone navigation keeps the sidebar

- The user prefers a sidebar to a top bar on phones ("it's more appealing").
- So on narrow screens the sidebar stays, hidden behind a menu button and sliding in from the left. Books fill the first screen.

## 2026-12-11: Garamond is the default reading font

- The user asked for Garamond as the default.
- Android ships no Garamond, so Readmax bundles EB Garamond: SIL Open Font License 1.1, from `@fontsource-variable/eb-garamond` 5.3.1 (verified, `npm view`). It is variable, so bold and italic need no extra files. The copy in `public/fonts/` is 512 KB.
- Book pages render in their own frames, so they load the font CSS by absolute URL from the app's origin. This works on Android with the current CSP (verified on the emulator). Windows uses the same CSP and origin scheme (assumed to work; checked by opening a book on the PC).
- Settings saved by 0.4 had "Book" (the publisher's font) only because it was the old default. They move to Garamond once. A font picked on purpose stays.

## 2026-12-12: patch foliate-js at build time, not fork it

- **The bug:** a tap turn slid to the next page and jumped back. Measured over Chrome DevTools on a debug build: the snap that foliate runs after every touch saw `scrollLeft` 386.667 against a page offset of 386.75, so its `===` check failed and it animated to the page it was already on. That animation ended last and undid the turn.
- **The fix:** accept a position within 1 px. One line in foliate's `paginator.js`, rewritten by `scripts/lib/foliatePatches.ts` when Vite builds. The PDF.js path rewrite moved there too. Each patch fails the build if upstream changes its line.
- **Why not fork:** foliate-js stays a clean pinned submodule, so updating it stays a `git pull` plus a build that names any patch that no longer applies.
- **Would change it:** many more patches, or upstream taking this fix (worth offering it to foliate-js).

## 2026-12-12: fonts: no Bookerly, Literata bundled

- **Bookerly:** Amazon's corporate typeface, made by Dalton Maag for Kindle. Free downloads exist, but no open licence covers them, and the font's own copyright notice forbids changes without Dalton Maag's written permission (verified, [Wikipedia](https://en.wikipedia.org/wiki/Bookerly) and [EditionGuard](https://www.editionguard.com/?p=17548)). The Arch Linux package lists its licence as unknown (verified, [AUR](https://aur.archlinux.org/pkgbase/ttf-bookerly)). So Readmax does not ship it. No primary Amazon or Dalton Maag licence text was found (unknown); a written licence from them would change this.
- **Literata** ships instead: Google Play Books' reading font, SIL OFL 1.1 (verified, the LICENSE in `@fontsource-variable/literata` 5.3.1). Weight axis only, 355 KB; the optical-size files would be 746 KB (measured).
- **Next:** let the user add their own font file. That covers Bookerly for anyone who has a copy, without Readmax distributing it.

## 2026-12-12: online catalogs: legal defaults, any source the user adds

- **Decided with the user:** Readmax ships legal catalogs by default (Project Gutenberg, Standard Ebooks, Internet Archive) and lets the user add any source themselves, Anna's Archive included.
- **Why not bundle Anna's Archive:** it indexes pirated copies. A built-in shadow library risks removal from Google Play (assumed from its public reputation; check Play's policy before the Play release). A source the user types in is the user's choice, as with a browser.
- **How:** OPDS, the standard catalog feed. foliate-js ships `opds.js` (verified, the file exists). Sources without OPDS (Anna's Archive has none, assumed) need a second path: a page opened in the system browser, with downloads picked up from the Download folder.

## 2026-12-12: settings: reader settings in the page, app settings in Rust

Reader settings (font, size, theme and the rest) stay in the page's localStorage, per device, as before. Settings that Rust acts on live in `app-settings.json` in the app data folder (`src-tauri/src/app_settings.rs`). The first is the Windows close button: hide to the tray (default) or quit.

- **Why:** the close button is handled in Rust, and it must work even when the page is busy or broken. Reading localStorage from Rust is not possible.
- **Why one Settings page that reuses the sheets' controls:** the reader's Text, Theme and Layout sheets and the Settings page show the same components, so a control is written once and a change in either place is the same change.
- **What would change it:** sync (M5). Settings that should follow the user between devices would move to the synced store; the per-device split stays.

## 2026-12-12: settings in categories; new text options default to the book's style

The user asked for "settings proper with category and good amount of stuff". Settings opens on a list of categories, and each one opens its own page, the way Android's own settings and Moon+ work. The Text page gets a sample paragraph, since no book is open there.

- **Why categories over one long page:** with about thirty controls, one page on a phone is a long scroll with no landmarks. A list of six rows with a one-line hint each shows where things are.
- **Why the new text options start at "Book's own":** a book's indents and paragraph gaps are part of its design (poetry, letters, block quotes). Readmax only overrides them when the reader picks a value, so an upgrade changes nothing on the page.
- **Why hyphenation keeps the old behaviour on upgrade:** before 0.4.11 justified text was hyphenated and left-aligned text was not. Saved settings without the new switch get it from their alignment.
- **Why the app's look is apart from the book theme:** a sepia or black page and a dark library are separate wishes. The look is stored per device in localStorage and set on `<html>` as `data-look` before the first paint, so the library never flashes the other look.
- **Left out, as suggestions in PENDING:** brightness by swiping the edge, custom book CSS, start with Windows, battery in the status line.

## 2026-12-12: Android updates through android.json and the system installer

The user asked for updates inside the app, since the APK is the only way to get Readmax on Android for now. Each release now publishes `android.json` (version, notes, APK link) beside `latest.json`. The app fetches it from the releases repo's `latest/download` link, downloads the APK into its cache and opens Android's installer through the FileProvider it already had.

- A separate file, not an `android` entry in `latest.json`: the Tauri updater on Windows reads `latest.json`, and an unknown platform entry there is a risk for no gain.
- No signature file of our own: Android refuses an update signed with a different key, which is the same guarantee the minisign check gives on Windows.
- A failed check is logged, not shown. A reader is often offline; a red banner on every offline start would be noise.
- Rejected: the Play in-app update API (needs Play distribution) and a third-party updater library (more code to trust for one download and one intent).

## 2026-12-12: Google sign-in: tokens in native code, Drive calls from the page

The user asked for sign-in like Readest's before word meaning, so M5's sign-in moved earlier. The "sync research (M5)" entry already chose the flows (browser, loopback and PKCE on Windows; AuthorizationClient on Android). This entry decides where the HTTP calls run.

Criteria, in order: no new TLS or crypto stack to build for Android; the refresh token never reaches the page; one implementation of the Drive calls; little new code to trust.

| Option                                                      | Android TLS                                                                                                                                                                         | Refresh token  | Drive calls        | New code |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------ | -------- |
| Rust reqwest everywhere, platform verifier                  | Needs JNI setup and the verifier's Android library (verified: reqwest 0.13 uses rustls-platform-verifier, and on Android rustls gets no crypto provider in this tree, `cargo tree`) | Rust           | One, in Rust       | High     |
| Rust reqwest everywhere, bundled root certificates and ring | Works, but the roots go stale between releases (assumed)                                                                                                                            | Rust           | One, in Rust       | Medium   |
| Kotlin HTTP on Android, Rust on Windows                     | Platform TLS                                                                                                                                                                        | Native         | Two                | High     |
| **Native code for tokens, page `fetch` for Drive**          | Platform TLS (the WebView's)                                                                                                                                                        | Native on both | One, in TypeScript | Low      |

- Picked the last. Drive and the token revoke endpoint answer the cross-origin preflight for both page origins, `http://tauri.localhost` and `https://tauri.localhost` (verified with curl, 2026-12-12).
- Runner-up: reqwest with bundled roots. It would win if sync had to run with no page open.
- Windows uses reqwest from Rust only for the token endpoint. Tauri already builds reqwest, rustls with ring, sha2, base64 and getrandom, so nothing new compiles (verified, Cargo.lock). reqwest's `rustls` feature was rejected: it pulls in aws-lc-sys, a C library.
- rustls 0.23.48 marks ring as deprecated for lacking post-quantum key exchange. Readmax still uses it, as Tauri's updater does; aws-lc-rs is the only provider with post-quantum support.
- The Desktop client secret is in the source. Google treats it as public for desktop apps (verified, "sync research (M5)").
- A Drive scope the user unticks on the consent screen fails sign-in with a reason, instead of failing later in sync.

## 2026-12-12: faster pushes

Proposed in a side chat; the user approved it there ("Do it") and confirmed it in this session ("Yes, slim it").

- The pre-push hook no longer builds the Android APK. It still runs everything else in `scripts/ci_local.sh`: npm ci, typecheck, lint, format, frontend tests and build, Rust format, Windows clippy and tests, and Android arm64 clippy. GitHub CI runs the full script, APK build included, on every push; the Release workflow builds the signed APK.
- This narrows the global rule "run every CI step locally before every push" for this repo: a Kotlin or Gradle error now shows up first in GitHub CI, minutes after the push, instead of before it. Clippy still catches Rust errors for Android.
- Push once per feature, not once per commit. Commits stay small.
- Do not wait on GitHub CI after a push. Start the next task, check the run when it ends, and fix a failure at once.
- Keep the emulator running between Android checks, and build one debug APK per feature rather than per small fix.
- Batch features into releases.

## 2026-12-12: word meaning: ship WordNet in the app

The plan said "download WordNet on first use". Measured before building, with the real 2026 data (128,063 words, 185,181 senses):

| Option                   | Size added                                          | Offline                 | Run-time code                                          |
| ------------------------ | --------------------------------------------------- | ----------------------- | ------------------------------------------------------ |
| **Ship it in the app**   | 5.2 MB gzip to the APK and to the Windows installer | From the first lookup   | None: one build step                                   |
| Download on first use    | None                                                | After one online lookup | A downloader per platform, hash check, progress, retry |
| Online only (Wiktionary) | None                                                | No                      | Network errors while reading                           |

- Measured in the 0.4.12 release: the APK grew 5.6 MB (14.7 to 20.3 MB) and the installer 5.4 MB (7.3 to 12.7 MB). False: the earlier claim that the installer would grow only about 3 MB. The table is already gzipped, so the installer's LZMA cannot shrink it again.
- Picked shipping it. The runner-up, download on first use, wins if Readmax adds dictionaries for other languages.
- Source: Open English WordNet 2026 edition, CC BY 4.0 plus the WordNet licence (verified, the repo's LICENSE.md). Credited in the sheet and in Settings > About.
- `scripts/assets/make-dictionary.ts` downloads the release file and refuses it unless its SHA-256 matches the pinned one, then writes a gzipped table (git-ignored). Rust embeds it with `include_bytes!` and builds a SQLite index in app data on the first lookup: 0.48 s and 21.7 MB on the dev PC (measured, release build).
- Senses keep WordNet's order, most common first. An alphabetical sort first broke this; a test now guards it.
- Base forms use WordNet's own suffix rules plus its table of irregular forms. Each irregular form keeps its part of speech: the emulator showed "drew" opening on "draw" the noun ("a gully") until it did.
- The index builds in 1.2 to 1.3 s on the emulator (measured, app log). The table's version is in the file names, and start-up deletes indexes from older versions.
- Selecting a word hides the reader's bars, so the Define bar never covers the tool row.

## 2026-12-13: online catalogs: native HTTP, one feed model, Gutenberg first

Checked the default sources with curl before building (verified, 2026-12-13):

| Source                 | Feed                                        | Open to all                                                              | CORS                                    |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------- |
| Project Gutenberg      | `gutenberg.org/ebooks.opds/`, OPDS 1 (Atom) | Yes                                                                      | `*` on the feed; **none** on book files |
| Standard Ebooks        | `standardebooks.org/feeds/opds`             | No: 401, needs a paid Patrons Circle email                               | `*`                                     |
| Internet Archive (old) | `bookserver.archive.org/catalog/`           | Dead: no answer in 20 s                                                  | n/a                                     |
| Internet Archive       | `archive.org/services/opds`, OPDS 2 (JSON)  | Yes, but 3 of the first 4 search results were loans that need an account | `*`                                     |

- **Defaults change:** Project Gutenberg and the Internet Archive, showing only books with a free download. Standard Ebooks drops out of the defaults: its feed is for paying patrons. It comes back as a preset once feeds with a login work (PENDING).
- **HTTP in native code, not the page.** Criteria: works for feeds and files without CORS, works on Android, streams large files to disk, small to maintain.

| Option                                    | No-CORS servers                          | Android TLS                                        | Streams to disk           | Cost                                                                      |
| ----------------------------------------- | ---------------------------------------- | -------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------- |
| Page `fetch`                              | No: Gutenberg book files fail (verified) | Yes                                                | No (whole file in memory) | Wider CSP `connect-src`                                                   |
| `tauri-plugin-http` 2.10.0                | Yes                                      | Yes (assumed, webpki roots)                        | No, through the page      | A second reqwest (0.12 beside our 0.13, verified from crates.io)          |
| reqwest on both, webpki roots on Android  | Yes                                      | Yes, but ignores the phone's own certificate store | Yes                       | Android still needs Kotlin to write into a folder grant                   |
| **Kotlin on Android, reqwest on desktop** | Yes                                      | Yes, the phone's own trust store and proxy         | Yes                       | Two small implementations; both already exist for APK updates and sign-in |

- **Picked:** Kotlin `HttpURLConnection` on Android and reqwest on desktop, the same split as APK updates and sign-in. Runner-up: reqwest on both, if a third platform arrives.
- **One feed model:** foliate-js's `opds.js` turns OPDS 1 Atom into the OPDS 2 JSON shape (verified, reading `getFeed`), so OPDS 2 feeds such as the Internet Archive's need no second parser.
- **Downloads go into a library folder** and the folder is rescanned. On Android, folders now keep write access when picked. A folder added before this keeps only read access; Readmax says to add it again.

## 2026-12-13: library grouping: groups are labels, nested by name

The user asked for Readest-style grouping. Design: `docs/superpowers/specs/2026-12-13-library-grouping-design.md`.

- **Labels, not folders** (the user's choice): a book can be in several groups. It covers the one-group case too, and today's shelves already work this way, so no shelf changes meaning. Readest's groups behave more like folders. "Move to group" gives the folder-style move in one step.
- **Nesting by name path** (`Fiction/Fantasy`), not a `parent_id` column: no schema change, and M5 sync can match groups by name across devices, where row IDs differ. The cost is that renaming a parent rewrites its children's names in one transaction. What would change it: sync turning out to key groups by ID anyway.
- **Group by Folders is a live view** of the subfolders, not a copy made at import as Readest does, so it stays right when files move on disk.
- **Status comes from progress** (not started, reading, finished at 99%); no new stored field.
- **Shipped in four steps**, one release each: Group by (0.4.14), selecting, nesting, dragging.

## 2026-12-13: dragging books ships on the phone too, 500 ms hold

A book held still (within 8 px) for 500 ms lifts and can be dragged. On a touch screen, a lifted book that stays still another 500 ms, or is let go, starts selecting.

- **Why:** the design asked whether dragging fights scrolling on the phone; if so, dragging would be PC-only. It does not (verified on the emulator, Android 17, with `adb shell input motionevent`): a quick swipe and a slow scroll that starts on a book both scroll; a still press selects; hold then move drags onto a book, a group tile and the bar at the top; pull to refresh still works, and a lifted book dragged down at the top does not pull. The WebView's own long-press (400 ms, `long_press_timeout`) fires first and is ignored; it does not cancel the touch.
- **How the touch is kept:** once a book lifts, a capture listener cancels `touchmove`, so the page does not scroll under it, and the pull to refresh lets go of a touch another gesture cancelled.
- **Would change it:** a real finger on the user's phone. `input motionevent` has no jitter and about 200 ms between events, so the 500 ms hold and the 8 px still zone are not yet checked by hand.

## 2026-12-14: metadata source: Open Library first, asked only when the user wants it

**Criteria**, set before comparing: free and legal for a distributed app with no server (must); no secret shipped in the app (must); may be used in a paid version later (high); covers and series quality (high); simple terms (medium).

| Source                                        | Free for a serverless app                                                                  | Secret in the app                 | Paid app allowed                                                               | Quality                                         | Terms                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| Open Library                                  | Yes; 1 request/s, 3/s with a User-Agent and email; covers by ISBN 100 per 5 min (verified) | None (verified: no key mentioned) | Not forbidden; "not a backend for high-traffic commercial services" (verified) | Measured below                                  | Cache; no bulk crawl; courtesy link. No licence named for data or covers (verified) |
| Google Books                                  | Needs a key; a keyless call returned 429 here (verified)                                   | API key                           | No user fee without written permission (verified, terms)                       | Unknown: not measured                           | "Powered by Google", a link per result, no reordering (verified)                    |
| Hardcover                                     | A personal token or OAuth per user (verified)                                              | None with OAuth                   | Some restrictions on user data (verified)                                      | Unknown: not measured; series data assumed good | Beta, "could break"; images are user uploads, DMCA policy advised (verified)        |
| Simplest: none, read only what is in the file | Yes                                                                                        | None                              | Yes                                                                            | Already built                                   | None                                                                                |

Sources: [Open Library API](https://openlibrary.org/developers/api), [Covers API](https://openlibrary.org/dev/docs/api/covers), [licensing](https://openlibrary.org/developers/licensing), [Google Books terms](https://developers.google.com/books/terms), [branding](https://developers.google.com/books/branding), [Hardcover API docs source](https://github.com/hardcoverapp/hardcover-docs/blob/main/src/content/docs/api/Getting-Started.mdx).

**Measured** (2026-12-14, 20 books searched by title and author on `search.json`, popular English titles plus two Indian and two Japanese): 20 found, 19 with a cover id, 19 with an ISBN, 4 with a series name out of about 10 series books. One first result was the wrong book of the series ("The Three-Body Problem" gave "The Dark Forest"). Cover correctness was not checked by eye.

**Decision:** use Open Library for missing covers. Keep series from the file and the folder names; take Open Library's series only as a suggestion. Look up one book when the user taps "Find cover", not a background sweep, and cache the answer. Show the match before saving it. **Runner-up:** Hardcover through OAuth, if series turns out to matter more than covers. **What would change it:** a measured Hardcover series hit rate far above 4 of 10, or Open Library limiting us.

The User-Agent asks for a contact address: use a project address, not a personal one (to be chosen).

**ISBN from the file** (not built, not measured):

- EPUB: `dc:identifier` in the OPF. Accept `urn:isbn:...`, `opf:scheme="ISBN"` and EPUB 3 `identifier-type`, then check the check digit, since many identifiers are UUIDs. `meta/epub.rs` does not read it today (verified).
- PDF: the XMP `prism:isbn` or `dc:identifier` if present, else search the text of the first few pages for "ISBN". Scanned PDFs have no text.
- How often real files carry one is **unknown**. Measure on the user's library before relying on it. Title and author search is the fallback and the case measured above.

## 2026-12-14: 10,000 books: two things miss the 100 ms target

Target: every interaction under 100 ms. Scripts: [bench/library-10k](bench/library-10k/). Run on the PC at commit 705a977. The phone numbers are Chrome with the CPU slowed 4 times, a stand-in, **not** a phone.

**SQLite** (Python's SQLite 3.53.0, the real schema and `BOOK_SELECT`, median of 7; verified):

| Books in groups | `all_books` | With an index on `shelf_books(hash)` |
| --------------- | ----------- | ------------------------------------ |
| 0               | 143 ms      | 159 ms                               |
| 1,000           | 1,062 ms    | 149 ms                               |
| 5,000           | 4,328 ms    | 167 ms                               |
| 10,000          | 9,626 ms    | 154 ms                               |

`shelf_books` has the key `(shelf_id, hash)`, so looking up by `hash` scans the whole table for every book (`SCAN shelf_books` in the query plan). This grows with books times memberships. Counting one folder's books takes 5 ms. `library_books` is a plain (not `async`) Tauri command, so this time likely blocks the window (assumed from Tauri's threading rules; not observed).

**The library screen** (the real React app, production build, faked backend, Chrome 159, 412 x 915; verified):

|                                          | 1,000 books | 10,000 | 10,000 + `content-visibility` | 1,000, CPU x4 | 10,000, CPU x4 | 10,000 + cv, x4 |
| ---------------------------------------- | ----------- | ------ | ----------------------------- | ------------- | -------------- | --------------- |
| First grid                               | 0.7 s       | 3.4 s  | 2.7 s                         | 4.2 s         | 26 s           | 14 s            |
| Type one letter in search                | 55 ms       | 466 ms | 259 ms                        | 423 ms        | 2.6 s          | 1.6 s           |
| Clear the search                         | 304 ms      | 2.3 s  | 1.0 s                         | 1.6 s         | 15 s           | 7.6 s           |
| Late frames while scrolling (over 25 ms) | 0 of 120    | 5      | 9                             | 1             | 84             | 118             |
| DOM elements                             | 9.8k        | 95k    | 95k                           | 9.8k          | 95k            | 95k             |

The grid draws every book. `loading="lazy"` works (119 covers requested of 10,000), and parsing the 3.6 MB list takes 7 ms, so the cost is the DOM.

**Cover cache:** 20 real Open Library covers resized to 360 px, JPEG 82: mean 40 KiB, median 35, max 71 (verified; Pillow, not the app's Rust encoder). 10,000 books: about **400 MB** on disk. No size cap is needed yet, but nothing deletes a cover when its book is removed (searched the code; only a test removes one).

**Decision:**

1. Add the index in a new migration. It is one line and removes the multi-second load.
2. Virtualize the grid (render only rows near the screen). `content-visibility` alone helps search by about half and makes scrolling worse on a slow CPU, so it is not enough. Libraries were not compared; do that when building.
3. Delete a book's cover when the book is pruned. Leave the cache size uncapped.

Not measured: a real phone, the Android WebView, folder scan time at 10,000 files, memory on a phone.

## 2026-12-14: homepage and privacy policy on GitHub Pages

Google's Audience page refused **Publish app** until Branding had a homepage URL and a privacy policy URL (verified: its message on the user's console, 2026-12-14). "sync research (M5)" was right that a non-sensitive scope needs no app review, but it missed this requirement.

- **Where (replaced 2026-12-17: now `https://vaibhavshiroorkar.github.io/readmax/`, from `site/` in readmax):** GitHub Pages on the public readmax-releases repo, from its `docs/` folder: `https://vaibhavshiroorkar.github.io/readmax-releases/` and `.../privacy.html`. Free, and the repo already hosts the downloads. The source repo is private, so it cannot serve Pages on the free plan (assumed from GitHub's plan limits; not tried).
- **Runner-up:** a new `vaibhavshiroorkar.github.io` repo. It gives a shorter address and room for the planned web reader, at the cost of one more repo.
- **What the policy says:** written from the code on 2026-12-14 (verified by search): no analytics or tracking; the library stays on the device; sign-in asks only for `drive.appdata`; outside connections are the GitHub update check, the catalogs the user browses, and Google search for selected text. It says sync is not built yet.
- **Contact:** GitHub issues on readmax-releases, not a personal email, so no address is published.
- **Keep it true:** any new network connection or data store changes the policy in the same commit.
- **Would change it:** a custom domain, or the web reader needing its own site.

## 2026-12-14: Settings and Account are separate drawer entries

The user asked to move Settings above Account and to put Folders and rules inside Settings.

- **Drawer foot:** Settings, then Account. In 0.4.24 Settings opened only from a link on the Account page, which hid it.
- **Folders and rules is a Settings category, first in the list.** It is still a library page, so the + button stays on it (its text says "Use + to add a folder") and the library's button styles apply inside `.folders` even under `.settings` (`library.css`).
- **Account has no back button.** It is a top-level page now; Back on Android returns to All books.

## 2026-12-14: folder groups and a faster library

The user reported the app had become "really slow", downloads included, and asked for groups made by dropping a book on a book, with a four-cover preview, working inside groups too.

**Speed.** Read from the code and measured (verified unless marked):

- Since 0.4.24 the page draws covers the native side cannot, and reloaded the whole library after each one (`renderCovers.ts`). A reload reads every book under the store lock, so opening a book or saving a download waited behind it. A test showed 5 reloads for 5 covers; it now reloads at most every 2 s and once at the end.
- One library read with the 0.4.24 schema and 10,000 books took 546 ms with 1,000 books in groups and 5,047 ms with all of them (`sqlite_bench.py`, median of 7, this PC). Migration 8 adds an index on `shelf_books(hash)`: 82 ms and 91 ms. A Rust test checks the query plan.
- Redrawing the grid on a reload: 16 ms at 1,000 books and 48 ms at 3,000 on this PC (the benchmark's new `reload()`). After the change, no task over 50 ms at 3,000 books; an exact time could not be taken because the browser pane was not on screen. A phone is slower (assumed, 4 to 10 times).
- The downloads themselves were not slow: both stream in 64 KiB chunks and report whole percents (read the code). They waited on the library, as above (assumed from the lock; not timed on a phone).
- Not done: grid virtualization stays in PENDING.md.

**Groups** (design: `docs/superpowers/specs/2026-12-14-folder-groups-design.md`). The user picked both recommendations: grouped books leave the top level, and tiles replace the 0.4.24 tabs.

- Why the drop broke: 0.4.24 made Manual the default order, and with Manual order a drop on a book only moved it. Now the middle fifth-inset of a cover makes a group and the rest moves the book by the nearer half (`bookDrop` in `drag.ts`).
- Groups stay labels: a book in two groups shows in both tiles.
- Runner-up: keep the tabs and add tiles. Rejected by the user: two ways to reach the same group.
- Would change it: a user with hundreds of groups, where a tile per group crowds the top level more than the tabs did.

## 2026-12-14: releases build on a self-hosted runner on the owner's PC

The private repo used up its free GitHub Actions minutes, so GitHub refused every run (verified: three CI attempts on 2026-12-14). Windows minutes count at a higher rate, so each release used a large share.

- **Picked:** a self-hosted runner on the owner's Windows PC (`~/actions-runner-readmax`, label `readmax`). GitHub bills no minutes for self-hosted runners (GitHub docs, "GitHub Actions billing"). The signing keys stay in GitHub secrets. The Android job now runs under Git Bash with the local SDK.
- **Runner-up:** make the repo public, which gets unlimited standard minutes. Rejected for now: it publishes the source and its history.
- **Not possible:** a fully local release. The Windows updater signing key is only in GitHub secrets.
- **Would change it:** the PC being unavailable at release time, or the repo going public.

## 2026-12-15: group order lives in the database; moving a group is a drag

Groups can be put in order by hand and nested by dragging their tiles (design: [2026-12-14-group-tiles-drag-design.md](superpowers/specs/2026-12-14-group-tiles-drag-design.md)).

- **Picked:** a `position` column on the groups table (migration 9). NULL means never placed: those sort by name after the placed ones, so a new group lands at the end. A rename keeps the row, so the order survives it; a group moved to another level loses its place there.
- **Runner-up:** a list in `localStorage`, like the hand order of books. Keyed by path, it would break on every rename, and it would be a second store of group data that later sync could not see.
- **Rename edits the name only.** Typing `/` in Rename used to move a group; the user asked for "Rename", not "Rename or move", and nesting is now a drag. The group picker in the selection bar still accepts `Fiction/Fantasy` for a new nested group.
- **Would change it:** sync merging groups from two devices with different orders, which needs a rule for whose order wins.

## 2026-12-15: a group tile shows in every section its books are in

With Section by on, group tiles used to sit in one row above all the sections, so a group never showed under its own section (design: [2026-12-15-groups-in-sections-design.md](superpowers/specs/2026-12-15-groups-in-sections-design.md), the user's choice).

- **Picked:** a tile goes in every section that holds one of its books (or its subgroups' books), the way a book with two tags shows under both. A group stays one group: sections are worked out from the books, so a tile in two sections opens the same group. An empty group has no section and shows above them.
- **Runner-up:** one tile per group, under its first book's section. Rejected: a group of mixed books would be missing from the other sections.
- **Not done:** a group that belongs to one section only. Sections come from book metadata (folder, tags, series), not from the store, so that needs a new link between groups and sections.
- **Would change it:** groups so large and mixed that one shows in most sections and crowds them.

## 2026-12-15: reading positions sync, shipped in the 0.4 line

The user asked for sync in the next version ("Turn sync on in this version as well"). It follows [the sync design](superpowers/specs/2026-12-14-sync-design.md); what changed while building is there under "Built differently".

- **One whole file per device instead of an append-only log.** Each device rewrites `positions-<device>.json` with its own latest page turn per book. With one writer per file there is still no conflict in Drive, and a whole file needs no compaction. A few hundred books make a few tens of KB.
- **The page talks to Drive, Rust keeps the positions.** Sign-in already handed the page an access token; Rust only lists this device's positions and applies newer ones, in one transaction, for books in this library (migration 10, `positions.device`).
- **No prompt before opening.** The book opens at the newest place and offers the way back. A prompt would hold the book closed while the user decides, for what is almost always the place they want.
- **The Google desktop client stays out of git.** Google treats its secret as public, but the user chose to keep it out: `build.rs` reads it from the environment or `~/.readmax/google-client.env`, and the release workflow fails without it. Runner-up: commit it, which Google's own docs allow.
- **Would change it:** highlights and notes (M6) need a merge by ID, so they get their own file per device rather than growing this one.

## 2026-12-15: the Internet tab is a web view inside Readmax

The user asked for an "internet tab on the left for anna archive and stuff" (design: [2026-12-13-website-sources-design.md](superpowers/specs/2026-12-13-website-sources-design.md), approved 2026-12-15).

- **Picked:** an in-app web view under an Internet item in the side menu. Windows: a Tauri child web view in the main window (Tauri's `unstable` feature), whose downloads `on_download` moves into a library folder. Android: a plain WebView from the library plugin, laid over the app, whose downloads go through the Online library download code. Readmax draws the bar above it.
- **Why not Tauri on Android too:** wry keeps one web view per Android activity and has no download hook there (verified in the wry 0.58.2 source).
- **Runner-up:** the user's own browser plus "Open with Readmax". The site would not be inside the app, which is what the user asked for.
- **Still no presets.** The site list starts empty; the user adds sites (the 2026-12-12 decision).
- **Would change it:** sites the user needs failing in the Android WebView (a captcha loop). Android then falls back to the runner-up.

## 2026-12-15: book files sync through a visible Readmax folder in the user's Drive

The user asked for "Books on both devices", then "everything should be seamless and same across devices" (design: [2026-12-15-book-sync-design.md](superpowers/specs/2026-12-15-book-sync-design.md), approved with the recommended answers).

- **Picked:** book files in `My Drive/Readmax` through the non-sensitive `drive.file` scope. The library list stays in the hidden app-data folder, one file per device, like positions. The user sees the space the books take in a 15 GB shared with Gmail and Photos, and the books outlive Readmax's access.
- **Runner-up:** the hidden app-data folder. No second consent screen, but it hides gigabytes and loses every cloud copy when Readmax's access is removed.
- **Rejected:** Share my library over Wi-Fi as the sync path. The PC must be on and on the same network, so it is not seamless.
- **Would change it:** Android unable to add `drive.file` to the existing grant without signing out (milestone B0 tests it first).

## 2026-12-16: smoothness pass

Measured on the Android emulator, not a phone: x86_64 debug APKs on Android 17, with the PC's GPU behind the emulator. "Before" is the build of `07f4ff2`, whose reader, sheets and sync code match 0.4.29; "after" is this change. Page turns: Alice's Adventures in Wonderland (Gutenberg EPUB), default reader settings, 20 swipes from 15%, `dumpsys gfxinfo` janky frames. Each run waited for the PC to go quiet: other sessions' builds pushed the same run from 50% to 97% late.

- **Cause: every frame of a page turn repainted the whole page.** foliate moves its page strip by `scrollLeft` inside an `overflow: hidden` box, and Chromium gives such a box no layer of its own. A CDP trace of 5 swipes showed 80 paints and 78 GPU raster jobs per swipe, and 320 ms of GPU-thread CPU per swipe.
- **Fix:** a build-time patch (`scripts/lib/foliatePatches.ts`) makes that box `overflow: auto` with no scrollbar, so it scrolls as a layer. foliate still moves it the same way. A second patch stops a touchpad's sideways wheel from scrolling it loose; touch was already held by foliate. A third puts the strip back after any scroll foliate did not make: in the browser, a selection drag held at the page edge let Chromium auto-scroll the now scrollable box 13 pages and stop between two. The guard remembers each offset foliate writes and restores it in the scroll event, before paint. Checked in the browser at phone width: the drag turns one page as before, and swipes, taps, arrow keys, PageDown and Space each land on a page.
- **Result, thread CPU per swipe** (robust to a busy PC): 8 paints, 14 to 15 raster jobs, 94 to 124 ms on the GPU thread. The main thread did not change (about 270 ms per swipe).
- **Result, late frames:** before 53.8% and 52.6%, after 42.4% and 33.4%; median frame 36 ms before, 24 to 29 ms after. A second round ten minutes later found the emulator itself degraded: Moon+ went from 7% to 83% late with nothing else running, and both Readmax builds sat at 82 to 87%. That round is left out. The emulator was still degraded at 04:12 (Moon+ 86%; the guest had 447 MB free and 940 MB in swap; CPU idle, thermal normal, 60 Hz); it was not restarted, since another session owns it.
- **Not comparable with 2026-12-12** (13 to 16%, Moon+ 4%): Moon+ measured 7% at best tonight, so the emulator is not in the same state.
- **Opening a book waited on Drive.** Each open pulled from Drive first, up to 3 s (sync design, "before a book opens"). First page 0.87 to 1.34 s after the tap. Now the pull is skipped when one finished under 30 s ago: 0.32 to 0.54 s. A pull that is running is still awaited, so returning to the app and opening a book at once still gets the other device's page. Trade-off: a push from the other device inside those 30 s waits for the next pull.
- **Opening a book flashed blank.** "Opening..." went away, the page stayed blank for about 0.2 s, then the text popped in (screen recording). The page now stays hidden until it is laid out at its start, then fades in over 0.16 s; "Opening..." appears only after 0.4 s.
- **The Define sheet jumped.** It slid up small with "Looking it up...", then grew when the meaning arrived 0.4 s later. It now waits for the meaning, at most 400 ms (the old "slow" mark), and slides up once.
- **Sheets, late frames before and after** (5 open and close cycles, same round): Book details 36.8% and 31.6%, Define 38.1% and 33.1%, side menu 29.1% and 28.6%, library to book and back 62.2% and 43.4%.
- **Not changed:** Book details shows no slide on the emulator. Its entrance runs, but frames stall for about 120 ms on the first raster of the new sheet, and the ease-out curve finishes 97% of the motion in 167 ms. Assumed emulator-only (slow GPU raster); the phone shows whether to soften the curve.
- **Found, left for later:** swipes do not turn PDF or comic pages (foliate's fixed-layout view has no swipe; taps work). After each turn, foliate walks the whole section file to find the visible text: 166 ms on the emulator for Alice's long files. An early exit once past the page would about halve it, but it is the code that finds saved positions, so it gets its own change.
- **Would change it:** a phone where the scrolling layer costs more than the repaint (memory on a low-end phone), or a page still drifting on some input the guard misses (it covers every scroll in paginated mode, so this would be a foliate write outside the strip).

## 2026-12-17: releases move into readmax

The user made readmax public on 2026-12-17 (MIT license). That removes the reason for readmax-releases: an installed app can read a public repo's releases with no token. This replaces "update files live in a public repo; source stays private" (2026-12-11) and the Pages location in "homepage and privacy policy on GitHub Pages" (2026-12-14).

- **Releases, `latest.json` and `android.json` live in readmax.** `tauri.conf.json` and `ApkUpdater.kt` read them from `github.com/vaibhavshiroorkar/readmax/releases/latest/download/`. `apk.ts` and `ApkUpdater.kt` accept only APK links under `.../readmax/releases/download/`; readmax-releases links are refused, since the app never reads update files from there again (unit test).
- **CI publishes.** A `publish` job in `release.yml` runs after both builds on a GitHub-hosted runner, with the built-in `GITHUB_TOKEN` (`contents: write`, this repo only). No extra secret, and `npm run release:publish` is gone. It refuses a tagged commit that is not on main. GitHub-hosted runs are free for a public repo (assumed from GitHub's Actions billing docs, not rechecked here; the first release's publish job checks it).
- **Builds stay on the self-hosted runner.** They need the signing keys and `~/.readmax/google-client.env`. A public repo with a self-hosted runner is a risk only when untrusted code can run on it: this workflow starts on tag pushes alone, which forks cannot make, and `ci.yml` uses GitHub-hosted runners. Moving the builds to hosted runners is a follow-up (PENDING).
- **Bridge release: 0.4.36.** Copies installed before the move read readmax-releases. 0.4.36 shipped in both repos: CI published it in readmax, and a one-time script copied it into readmax-releases with update files that linked there (old Android copies accept only those links; the Windows updater checks the signature, not the address). Copies that updated to 0.4.36 read readmax from then on. The script was removed once the bridge had shipped.
- **readmax-releases is deleted, not archived** (user's choice, 2026-12-17; this replaces the plan to archive it). First all 36 older releases, v0.4.0 to v0.4.35, were copied into readmax with their titles, notes, installers and APKs, marked not latest, without their old `latest.json` and `android.json`. Consequence: a copy below 0.4.36 that missed the bridge finds no updates and needs one manual install from readmax's Releases page. The user's own devices were on 0.4.36 first (assumed from the session that deleted it; not checked here). Verified 2026-12-17: `gh repo view` no longer finds readmax-releases; readmax lists 37 releases, v0.4.36 latest, and its `android.json` answers with 0.4.36.
- **Site:** homepage and privacy policy move to `site/` in readmax, published by `pages.yml` (Pages source "GitHub Actions"): `https://vaibhavshiroorkar.github.io/readmax/` and `.../privacy.html`. Not the `/docs` branch folder, because `docs/` holds the project's Markdown notes, which Pages would publish too. Contact is now GitHub issues on readmax. The user changed Google's Branding page to the two new URLs on 2026-12-17; both answer 200 (checked with curl).
- **Would change it:** the repo going private again, or a store (Play, Microsoft) becoming the main channel.

## 2026-12-19: sync keeps up by a cheap check every 20 s, not push

The user asked why they had to press Sync. Drive can push changes (`changes.watch`), but only to an HTTPS webhook, and Readmax has no server. So each device polls, and makes the poll cheap: one list of the app-data folder (100 quota units) compares the other devices' file names and modified times with the last full sync; the full sync (about 700 units) runs only when one changed (`src/sync/watch.ts`).

- **Rate:** every 20 s while the app is in front, 60 s while a PC window sits behind others, never while hidden; at once on return, focus and network back. Free Standard tier: 325,000 units a minute per user, 1,000,000 per project, no daily cap, no charges (Drive API quotas page, read 2026-12-19). A device in front uses 300 units a minute on checks.
- **Battery:** one small HTTPS request every 20 s, only while the screen shows Readmax.
- **Would change it:** many users at once (the project limit fits about 3,000 devices in front on checks alone; then check less often while reading), or a server of our own that could receive Drive's push.

## 2026-12-21: Readmax on the web is the reader alone, at readmax.shiroorkar.com/app/

The user approved option A of the web design note: "make web version, notify user with download".

- **What:** the same page, built with `--mode web`, swaps the Tauri modules for browser stand-ins in `src/web/`. It opens one local EPUB, PDF or CBZ and keeps the place in the browser. A notice points to the full app.
- **Why:** useful at once with nothing to install, free to host on GitHub Pages, no server that holds books, and no fork of the page.
- **Runner-up:** option B, the full library in the browser. Weeks of work before anything ships.
- **Would change it:** readers asking for their library on the web, which would start option B.

## 2026-12-22: fixed-layout swipe and the visible-text walk

Two items found in the smoothness pass (2026-12-16). Checked on a new Android 17 emulator (`readmax_m4_api37`, WebView 145) with x86_64 debug APKs under `com.readmax.m4reader`; the older Readmax AVD was gone, and the one running was another project's Android 14 image with WebView 113, which cannot open EPUBs (`Object.groupBy`).

- **Swipe on PDF and comic pages is Readmax code, not a foliate patch** (`src/reader/engine/fxlSwipe.ts`). foliate's fixed-layout view rebuilds its page frames on each turn, so there is no next page to drag in. The swipe uses foliate's own snap rule (finger travel plus speed times the page width past half a page), lets the page follow the finger, slides it out, turns, and slides the new page in. With page turn animation off (or reduced motion, or e-ink) it only turns. Up and down drags, two fingers and a zoomed page that can still pan are left alone. A held page image would start Android's image drag and cancel the touch, so drags are held in page documents.
- **The visible-text walk stops once past the page** (a foliate patch in `scripts/lib/foliatePatches.ts`). After the first node with a real box wholly after the page, nothing later is measured. Empty boxes (`display: none`) do not count: in a right-to-left book they map past the page.
- **Positions stay exact.** `foliateVisibleRange.test.ts` runs foliate's own function beside the patched one on every page of a fake laid-out chapter, left to right and right to left, and pages cut mid-word: the range start (where a saved place lands) always matches. The end differs only on a chapter's first page when it has a hidden element: foliate counted that element's empty box as visible and stretched the range to it; the patch ends at the page's last word. On the emulator, 20 swipes through Alice from 15% gave the same 35 relocations, CFI and fraction, before and after.
- **Numbers, Alice (Gutenberg EPUB), 20 swipes from 15%.** Walk time per relocation (from foliate's `createTreeWalker` to its last node, timed by a hook over DevTools; 35 relocations a run): before 7.7 and 6.9 ms median (p90 11.3 and 10.3), after 4.8, 4.3 and 4.3 ms (p90 9.4, 8.1, 7.6). `dumpsys gfxinfo` late frames: before 18.0% and 16.0%, after 16.4%, 16.4% and 20.2%; median frame 17 ms in all runs. So the walk takes about 40% less time, and late frames do not change measurably.
- **Not comparable with the 166 ms of 2026-12-16.** That emulator was degraded (Moon+ at 83 to 86% late frames, 447 MB free in the guest). On a healthy emulator the whole walk took 7 ms, so the gain is real but small; it grows with chapter length and is largest on a chapter's first pages.
- **Would change it:** a book whose layout puts visible text after a node that lies past the page in document order (absolutely positioned or floated blocks). The walk would then end the range early; the start, and so the saved place, is unaffected unless the whole page is such text.

## 2026-12-22: the Readmax folder is found by who made it, not by name or place

Book sync asks Drive for every folder Readmax made, uses the oldest one for new books, and reads books from all of them.

- **Why:** the search for a folder named Readmax at the top of My Drive missed one the user had moved, and made a second. With the `drive.file` permission Drive shows Readmax only what it made, and it makes no other kind of folder, so name and place add nothing.
- **Runner-up:** merge the folders by moving the files. Refused: the second folder is the user's, and a move from two devices at once is hard to undo.
- **Would change it:** Readmax making a second kind of folder in My Drive. That one would need a mark in `appProperties`.

## 2026-12-22: missing from Drive is not deleted, and sign-out revokes nothing

A book counts as deleted in Drive only when Google reports every copy this device saw as trashed. Signing out forgets the account on this device and leaves Readmax's access at Google alone.

- **Why:** a list can be empty or short for many reasons (no access, a hidden folder, a slow index), and the old rule then deleted every book on the device. Revoking ends sync on every device, and may hide the files Readmax made (assumed, one old report).
- **Cost:** a book deleted for good in Drive, its trash emptied before a device syncs, uploads again from that device. A lost book is worse than an extra one. After sign-out the token stays valid at Google until the user removes the access there.
- **Would change it:** a Drive call that says a file was deleted, not only that it is missing. The Changes API may do that (not checked).

## 2026-12-22: two files are the same book only when every byte matches

The user asked for duplicates to be prevented "using a stricter check rather than only name".

- **What:** the book id stays the partial MD5 (12 samples of 1 KB). When a new file has the id of a file in a library folder, Readmax compares the two files in full (`src-tauri/src/library/same.rs`) before it leaves the new one out or deletes one.
- **Why:** a file changed between the samples keeps its id. A test makes such a pair. The full read is rare, since it happens only when ids match.
- **Title and author only suggest.** Two different files with one title and author are both added, and listed as possible duplicates. The file name is never used.
- **Files outside the library folders are not copies.** An original in Downloads next to its copy in the main folder used to count as a duplicate.
- **Runner-up:** a full hash for every book. It reads the whole library again on the first scan, for the same answer.

## 2026-12-23: how old a WebView can be

Reading needs Chrome 103; a PDF needs 145. `public/old-webview.js` shows a message below 103, and `src/reader/engine/pdfSupport.ts` one for PDFs.

- **What sets 103:** unpacking an EPUB with `DecompressionStream("deflate-raw")`. Next below it come `findLastIndex` (97, foliate-js's page view) and the syntax `??=` (85, all of the app: older engines cannot parse it, which is the blank page). `Object.groupBy` (117) was the old limit for EPUBs; `src/util/groupBy.ts` adds it.
- **What sets 145:** PDF.js 5.5 calls `Map.getOrInsertComputed`, in the page and in its worker. From 119 to 127 a PDF never opened and said nothing.
- **How it was found:** the built web version ran in Chromium with every feature newer than version N removed, for N from 96 to 145, and opened the sample EPUB, CBZ and PDF. This shows missing JavaScript, not differences in layout.
- **The check asks for the feature, not the version number.** WebViews only gain features, so the newest one needed stands for the rest. The script is plain ES5 and outside the bundle, since an old engine cannot parse the bundle.
- **Runner-up:** our own inflate, to reach 97. Refused: more code for few devices, and the e-ink devices on WebView 83 to 86 stay out either way.
- **Would change it:** a new PDF.js or foliate-js in `vendor/`. Check both limits again then.

## 2026-12-23: books in Drive are found by their mark, not by folder

Book sync lists every file Readmax made in the account and takes those with a `hash` in `appProperties`. Before, it listed the Readmax folders, so a book the user moved elsewhere looked missing and uploaded again.

- **A copy outside the Readmax folder is never put in the trash,** also when the book is deleted in Readmax or has two copies there. The user put it there. Copies moved out long ago become visible with this change, and the old rules would have trashed them at once.
- **Trashed with a folder means missing, not deleted.** Drive marks such a file `trashed` but not `explicitlyTrashed`. Only a copy trashed by itself can count as a delete, as before.
- **Cost:** deleting a book in Readmax leaves a moved-out copy in Drive.
- **Assumed:** Drive names a file's folder in `parents` when Readmax made that folder. If it did not, the copy would count as outside and Readmax would trash nothing.

## 2026-12-23: a test build on Windows shares nothing with the installed app

- **The bug:** Credential Manager had one fixed entry, `google-refresh-token.com.readmax.app`, so every Windows build used the user's real sign-in and synced with their real Drive.
- **The rule:** everything follows the identifier the app runs under (`src-tauri/src/identity.rs`). A debug build with the real identifier runs as `com.readmax.app.debug`, set before Tauri starts. Why not only rename the sign-in entry: the data folder, the page's storage (with the sync state) and the single-instance lock follow the identifier too, so a debug build with the real one also opened the installed app's library.
- **Books folder:** Documents is one place for every build, so a test build makes `Documents\Readmax (<identifier>)`.
- **The installed app keeps its entry name.** A test compares the exact Windows name; another name would sign everyone out on update.
- **Still shared, on purpose:** the share port 41751 (a second build takes a free one), and Update, which runs the real installer.

## 2026-12-22: joining an account deletes nothing

Signing in and moving to another account go through one join step, then normal sync. What the user leaves out is kept in a list on the device (`src/sync/keptOut.ts`) that filters every sync.

- **Why:** delete marks made under one account used to act on the other, so a book deleted here long ago went to the trash in the new account's Drive. Marks dated before the join now do nothing on the other side.
- **Runner-up:** a separate library per account. A cleaner split, but it needs a database per account, and the user wants the local library to move into the new account.
- **Refused:** one-way sync for "this device's" and "the account's". A direction lasts, so reading places would stop flowing one way.
- **Cost:** a book deleted before the join can come back from the account. An extra book is better than a lost one.

## 2026-12-23: a mark set by hand wins over progress, and reading clears only To read

A book's status is its mark (`books.read_mark`), else what its progress says (`src/library/status.ts`). The mark and the reading place never change each other, with one exception: opening the book, or turning a page in it, clears To read.

- **Why To read clears:** it says "next", and opening the book answers it. Not started turns into Reading at the same moment.
- **Why Finished stays:** looking something up in a finished book must not unfinish it. Someone reading it again sets Automatic or To read.
- **Why a page turn clears it too:** a sync runs while a book opens, and can bring the mark in just after the open cleared it.
- **Tile:** one sign, a clock or a check, in place of the percent and the ribbon. It shows with Show percent read off too, since it is only on books the user marked.
- **Sync:** `readMark.<hash>` in the settings file, like a renamed title. So the newest change is the one a device noticed last: a mark set offline gets its time when that device next syncs.
- **Runner-up:** keep Finished only until the book is opened again. Refused: one tap on the wrong book would lose the mark.

## 2026-12-24: the full Readmax in a browser

The web version gets the apps' library and Drive sync. Options compared and sources: [the web design](superpowers/specs/2026-12-24-web-full-design.md). The user approved all six recommendations on 2026-12-24 ("Approve all"). Only the first is built.

- **Safety fix first:** the web page carries the apps' Content Security Policy in a meta tag, since GitHub Pages sends no headers. `npm run build:web` fails without it. Live since 2026-12-25.
- **Store:** the apps' own Rust library code, compiled to WebAssembly, with SQLite in the browser's private file storage. One set of rules for all three versions.
  - **Runner-up:** the official SQLite WebAssembly build, with the library rules written again in TypeScript.
  - **Would change it:** the trial cannot build on this PC and in GitHub's runner, adds over 4 MB to the download, or lists 10,000 books at under half the speed of Windows.
- **Sign-in:** a small helper on Cloudflare's free plan. It keeps the sign-in in an encrypted cookie, stores nothing and never sees books.
  - **Runner-up:** Google's own browser sign-in, which needs a click about once an hour.
  - **Would change it:** a web client that cannot see the apps' Drive files. Step 4 checks this first, with a test account.
- **Books download when opened.** The rest show with a cloud mark. A switch, "Keep all books here", gets everything.
- **Catalog books a site blocks arrive in two steps:** the browser downloads the file, then the user adds it. Refused: a relay on Cloudflare that carries the book file, too close to a server that holds books.
- **First sync:** books only come in, reading places go both ways. Adding and deleting from the web come a step later, because a cleared browser must never look like a delete.

## 2026-12-27: books that store every printed line as a paragraph

`src/reader/engine/brokenLines.ts` finds such chapters when they load and shows the lines of one paragraph inline. There is no switch: detection left all 12 other EPUBs in the user's folder untouched, along with made-up verse, dialogue, an index and a contents page.

- **Detection, all signs together:** at least 20 lines that follow each other, of nearly equal length; at least half start with a small letter; at most 35% end at a comma or full stop; and at least 85% are full, meaning the next word would not have fitted. Verse fails the last two. Within a chapter, a line that is not full ends its paragraph.
- **Saved places:** a CFI counts elements and letters. No element is added, moved or removed, and no text inside a paragraph changes. A space goes between two joined `<p>`, where a CFI keeps a number free whether text is there or not. Checked with 96 places from the old version opened in the new one, and 96 the other way.
- **Runner-up:** merge the paragraphs, or wrap them in one. Layout is faster, but saved places move, or foliate needs patches to skip the wrapper.
- **Cost:** opening a chapter of 2,000 lines takes about 50 ms longer on the PC and 75 ms on the emulator (370 to 445 ms). Page turns take the same time. Ordinary chapters only pay for a quick look at their text.
- **Not covered:** one paragraph with a `<br>` after every line (a joined line would need text added inside the paragraph, which moves places), lines stored as `<div>`, and quotes and lists. A hyphen at a line's end stays: "light-/house" reads "light-house", since the file does not say whether the hyphen belongs.

## 2026-12-27: favourites, tier lists, and sharing without a server

The user approved decisions 1 to 8 of [the design](superpowers/specs/2026-12-26-favourites-and-tier-lists-design.md) as recommended. Each privacy text needs their approval before its release. They approved the one for favourites on 2026-12-28: the word "favourites" in the list of what syncs, published with that release. They approved the one for tier lists on 2026-12-31, published with 0.5.20.

- **Favourites are apart from the status.** A finished book can be a favourite, and reading never changes the heart. Refused: a third status, and a hidden tag.
  - Kept as `books.favourite`, and `favourite.<hash>` in the settings file. The key is in `isOrganizationKey`, so a lost library database gets its hearts back instead of removing them everywhere.
  - A drawn cover starts its title below the heart, which would cover the first letter.
- **Tier lists:** several named lists, only with books the user adds, five rows with a name and a colour. A book that leaves the library stays in its lists, greyed.
- **Sync:** one entry per book in the settings file, as To read marks do, so books ranked on two devices both stay ranked. Older versions pass the entries on unchanged.
  - Kept as `tierList.<id>` and `tierBook.<list>|<hash>`. A book's place in its row is a whole number, 65,536 apart, so a move writes one entry. Refused: decimals, whose last digit can change on the way through JSON and make sync repeat itself.
  - **Runner-up:** a file of its own, as places have. The newest whole list would win and drop the other device's changes.
- **Sharing:** a picture made on the device, or a link that holds up to 100 books after the `#`. The page draws its covers and contacts no other site.
  - **Refused:** short links to lists kept on a server. That would hold users' data.
  - **Cost:** a link cannot be changed or taken back, and its format 1 must be readable for good.
- **Public profiles wait.** They need a server, accounts, moderation and another privacy promise.

## 2026-12-28: a home page at the main address, Readmax at /app/

https://readmax.shiroorkar.com/ is a proper home page with an Open Readmax button. `/app/` is Readmax and keeps its address. `/help/` is a guide. The user was asked "Shall I go with `/` as the home page and `/app/` as Readmax?" and answered "okay let's do it for all right". Google's rules: "The front page" in [the web design](superpowers/specs/2026-12-24-web-full-design.md).

- **Replaced the same day:** "Open Readmax", the app at `/` with the information at `/about/`, to switch once the library worked in the browser. Nothing of it was built.
- **Why:** nothing moves, so no link breaks and no browser storage is at risk. Google wants a home page that describes the app, and `/` is one.
- **Cost:** one more click for someone who types the main address. The installed web app opens straight into `/app/`.
- **Google Cloud:** only the old github.io addresses may need changing, by the user.
- **The home page promises only what works:** no library, sync or offline use in the browser before those are live.

## 2026-12-29: the trial says yes to the Rust library code in a browser

The app's own store, covers and metadata code (0.5.17, schema 16) compiled to WebAssembly without a change and ran in real browsers on this PC. Chrome gives the verdict, as fixed before the first run. The trial's code is deleted, as planned.

| 10,000 made-up books                          | Windows      | Chrome | Edge   | Firefox (3 runs) | Limit          |
| --------------------------------------------- | ------------ | ------ | ------ | ---------------- | -------------- |
| List of all books, as JSON                    | 59 ms        | 73 ms  | 81 ms  | 156, 167, 151 ms | twice Windows  |
| Against Windows in the same run               | 1            | 1.2    | 1.4    | 2.4, 2.6, 1.8    | 2              |
| Library the same after killed browsers        | not measured | yes    | yes    | yes              | any difference |
| Saved pages lost, killed 3 times while saving | not measured | none   | none   | none             | any            |
| One page turn saved                           | 0.3 ms       | 2.2 ms | 2.5 ms | 4 to 7 ms        | none           |

- **Build:** 3 minutes with two jobs. No LLVM: the Android NDK's clang does it.
- **Download:** 3,559,789 bytes plain, 1,364,331 gzip. Under 4,000,000 even if nothing is compressed.
- **Firefox misses the speed limit,** accepted as a known limit on 2026-12-29. Its 1.8 came from a run in which Windows itself was slow. The list still takes only about 0.16 s.
- **GitHub's runner** builds it too, with its own clang, in under 5 minutes. Chrome passes every check there: 93 ms against 60 ms for the list. [The run](https://github.com/vaibhavshiroorkar/readmax/actions/runs/52433468302).
- **Not tested:** Safari. The kills ended the browser, not the PC's power.
- **For step 2:** an upgrade with an old backup already there fails ("output file already exists"), and metadata cannot be read from a path. Both were expected and are in the plan.

## 2026-12-30: the library in a browser, as built

Step 2 of [the web design](superpowers/specs/2026-12-24-web-full-design.md), from [its plan](superpowers/plans/2026-12-28-web-library.md). The page is the apps' own page: `src/web/` stands in for Tauri, and `src-tauri/web/` runs the shared Rust library in a worker.

- **One tab has the library.** SQLite's browser storage opens for one worker only. A second tab asks the first to let go, and the first closes its book, which saves the place.
- **What a browser cannot do is hidden,** by `src/platform/abilities.ts`. Every command is listed in `src/web/commands.ts` with who answers it, and a test fails if a screen calls a hidden one.
- **The Back button** closes the top layer, through one history entry per open layer (`src/web/history.ts`).
- **A reload opens the same book again.** A new tab starts on the library.
- **Files that cannot be added** are named in the message after adding, not in Library problems: the browser keeps no copy to point at.
- **The old web version's books** leave their old place only once they are in the library, so a stop halfway loses nothing.
- **The C part of SQLite** compiles with the Android NDK's clang on this PC and on GitHub. No LLVM.
- **My files waits.** It is about real folders, which a browser does not have.
- **Testing a crash in Firefox:** several kills in a row put Firefox in safe mode. It restarts itself without its command line and keeps the profile locked, which looks like a library that hangs. Set `toolkit.startup.max_resumed_crashes` to -1 in the test profile.
