# Pending work

Milestones run in order. Each ends with a version tag. Finished items move to [CHANGELOG.md](CHANGELOG.md).

**GitHub CI minutes.** From 2026-12-14 GitHub-hosted runs were refused (the private repo used up its monthly minutes). Since 2026-12-17 the repo is public, so GitHub-hosted runs are free again (assumed, see DECISIONS.md, 2026-12-17). Release builds still run on this PC (self-hosted runner, see Releasing in `CLAUDE.md`); the pre-push hook runs the CI checks locally.

- [x] **Reinstall rustup on this PC.** The 0.4.26 release run deleted `~/.cargo/bin/rustup.exe`: `Swatinem/rust-cache` cleans `~/.cargo/bin` after a job, and on the self-hosted runner that is this PC's own folder (verified: the run log's "Cleaning cargo/bin" at 21:36 UTC matches the folder's change time; `cleanBin` in the action's source runs only with `cache-bin`). Fixed for later releases with `cache-bin: false`. Until rustup is reinstalled, `cargo` in a shell fails; the toolchain itself is intact in `~/.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin`. You run the installer from rustup.rs, or `winget install Rustlang.Rustup`. Reinstalled 2026-12-16: rustup 1.29.3 and cargo 1.100.1 run from a fresh PATH (checked in the smoothness session).

## What is left, 2026-12-26

A short index for the next session. Each item has its details under the heading named.

1. Highlights and notes, with sync: "M6: Annotations".
2. Backup and restore of the library in one file: "From the 2026-12-14 research". A restore must make a new library id.
3. Reading options B to F, approved: "Requested 2026-12-24: more options while reading".
4. Choose which folders sync, and custom covers in sync: "Requested 2026-12-15: books on both devices".
5. Catalogs that need a login: "Requested 2026-12-12".
6. Faster search and scrolling in large libraries (virtualize the grid): "From the 2026-12-14 research".
7. The full Readmax in a browser, step 2 (the library) released in 0.5.19, next is step 3 (install and offline): "Requested 2026-12-24: the full Readmax in a browser".
8. Suggested, not approved: block web pictures in books: "Release follow-ups".
9. Tier lists, next is 3 (share a picture), then 4 (share a link), approved: "Requested 2026-12-26: favourites, tier lists, public profiles". Favourites, tap to rank, dragging, and row names and colours are released.

## M4: Android (v0.5.0)

**Released in 0.5.0 on 2026-12-22.** The unticked items below stay open: your verdict, the benchmarks, an e-ink device and "Buttons don't work" need your phone or hardware, and some research is not finished.

- [x] Redesign the library navigation, make manual ordering the default, and repair and customize book covers. Released in 0.4.24. See [the library design](superpowers/specs/2026-12-14-library-navigation-design.md).

- [x] Delete books from Book details and fix missing EPUB cover pages and thumbnails. Released in 0.4.22.
- [x] Show Remove from library in Book details and in the toolbar when one book is selected. Released in 0.4.23.

You test by installing APKs on your phone, with no USB. Each step is checked on the Android emulator first. Speed is measured on the phone. No e-ink device is at hand, so e-ink mode is checked in grayscale on the emulator and the phone.

- [ ] **Phone UI pass, the rest.** The new look from [design/phone-ui-mockup.html](../design/phone-ui-mockup.html) shipped in 0.4.7. Still open:
  - The user's verdict on 0.4.7 on their own phone.
- [ ] **Phone baseline.** You run the page-turn and folder-scan benchmarks on the phone (pick a big book folder for the scan) and paste the results with the phone model: Chrome's reduced user-agent hides the model and Android version. They go into [DECISIONS.md](DECISIONS.md) and confirm or reverse the provisional Android go. A no-go on page turns means a native reader view for Android before the rest of M4.
- [ ] E-ink mode on a real e-ink device (only checked on the emulator so far). Does the black flash clear ghosting, and is 120 ms long enough for one panel update?
- [x] Welcome screen: if many books sit loose in `Download`, say to move them into a subfolder. The system picker refuses the `Download` root and accepts a subfolder (verified on the emulator, Android 17). Readmax cannot list `Download` without a storage permission, so the sheet says it to everyone. Checked on the emulator 2026-12-21: the line shows, the picker refused `Download` again, and `Download/M4Books` was accepted with its three books. Released in 0.4.49.
- [ ] "Buttons don't work" on the user's phone (reported on 0.4.6, "like the contents"). Not reproduced on the emulator: Contents opens and jumps in the sample EPUB and PDF. 0.4.7 shows an error when a contents link leads nowhere. Needs the user's book, phone model and which buttons. (A different tap bug, bars that would not show, came in after 0.4.7 and was fixed before 0.5.0.)

Research still open for M4:

- [ ] **Moon+ gap list.** The user's feature-by-feature comparison with Moon+ Reader: which Moon+ features they use daily. Ranked, it orders the work after the phone UI pass.
- [x] Research: platform design. Done 2026-12-21: keep one shared look, plus Fluent overlay scrollbars on Windows, each platform's focus ring, and a check that Android's predictive Back runs. No Material or Fluent skin. See [the note](superpowers/specs/2026-12-21-platform-look.md).
- [x] Research: e-ink devices. Done 2026-12-21: buy a Boox Go 7 (B&W, about $270) first, waiting on your OK. Keep the black flash; add the Onyx SDK only if the flash falls short. See [the note](superpowers/specs/2026-12-21-eink-devices.md).
- [x] Show a clear "WebView too old" message instead of a blank page. Released in 0.5.12. Built: below WebView 103, and for PDFs below 145 (DECISIONS.md, 2026-12-23). Verified: an EPUB and a CBZ open, and a PDF shows the message, in Chrome 113 on an Android 14 emulator (web version), and in the Android app there (2026-12-25). All three open in the app on WebView 145. The message below 103: a simulation and a jsdom test, no real engine that old. Some e-ink devices are stuck on WebView 83 to 86 (e-ink note above).
- [ ] **Hands-on rival testing on the emulator** (started 2026-12-12). Moon+ Reader 10.8, ReadEra 26.12.04 and Lithium 0.26 are installed from Google Play; the same four sample books sit in `Documents/TestBooks`. Done for Moon+, ReadEra, Lithium and Readest (COMPETITORS.md, the "Hands-on" sections). Still to do: KOReader, which waits for the user to allow "All files access"; and page-turn frame timing for Readest, rerun when nothing else loads the PC.
- [x] Page-turn smoothness: on the emulator Readmax had 13 to 16% late frames over 20 swipes (two runs), Moon+ 4% (`dumpsys gfxinfo`). Cause found and fixed in the smoothness pass (Requested 2026-12-14, item 2): the page was repainted on every frame of a turn. Released in 0.4.30.
- [x] Swipe to turn PDF and comic pages. foliate's fixed-layout view has no swipe; taps work (found in the smoothness pass, DECISIONS 2026-12-16). Built 2026-12-21 (`fxlSwipe.ts`, DECISIONS "fixed-layout swipe and the visible-text walk"). Checked on the emulator with the sample CBZ and PDF: swipes both ways, a short slow drag springs back, an up or down drag and a tap work as before, page turn animation on and off. Rechecked 2026-12-22 on 0.4.48's code: swipes, a tap and the saved place work in MOBI, AZW3, FB2, FBZ, EPUB, PDF and CBZ. Released in 0.4.49.
- [x] Faster end of a page turn: foliate walks the whole section to find the visible text after each turn, 166 ms on the emulator for Alice. An early exit once past the page would about halve it; it is the code that finds saved positions, so it needs its own tests. Built 2026-12-21: a foliate patch with tests that compare it with foliate's own walk on every page; numbers in DECISIONS, "fixed-layout swipe and the visible-text walk". Released in 0.4.49.

## Requested 2026-12-12 (to plan and schedule)

The user asked for these. Focus: text books (comics on hold). Proposed order, smallest and most reused first; each milestone ships as its own test build.

1. **Settings screen** (0.4.11)
   - Built and checked on the Android emulator 2026-12-12: categories, the new text, colour, page and status line options, reset. See CHANGELOG, Unreleased.
   - Released as test build 0.4.11 on 2026-12-12, at the user's word, before the Windows check.
   - [ ] Check on Windows by hand (the Window category, the app's look).
   - Suggestions, not planned: brightness by swiping the left edge, custom book CSS, start Readmax with Windows, battery in the status line (no reliable web API on Android).
   - Then, before word meaning (the user, 2026-12-12, "after completion"):
     - [ ] Covers still not visible. Where: asked 2026-12-12. Checked so far:
       - Android emulator, books opened with Open a file: covers show (verified 2026-12-12, The Painted Map and Saga 01).
       - False: "Windows refuses covers (asset protocol scope)". Every refusal in the log came from builds started inside the Claude app's sandbox, which redirects `%LOCALAPPDATA%` into `Packages\Claude_...\LocalCache`. A cover then resolves to that path and misses the allowed folder. Replaying Tauri's match in a test program showed it (2026-12-12). Readmax started normally is not redirected (assumed; can't be seen from the sandbox). Check covers on Windows by hand, not from a session.
       - Android emulator, a book found by a folder scan: the cover shows (verified 2026-12-13, "Welcome to the NHK!", the user's EPUB, whose cover the user reported missing). Its EPUB 2 `<meta name="cover">` gives a path, not an id; the reader still finds the image by name (checked with Readmax's own EPUB reader in a test).
       - [ ] Where the user sees a blank tile for that book: asked 2026-12-13 (Windows or the phone, and how the book was added). Not reproduced yet.
       - Built 2026-12-13: a new book opens on its cover page when it has one (the user's choice), not at the start of its text four pages later. Released in 0.4.18.
     - [ ] Updates inside the app for the APK: built (android.json per release, download, Android's installer). 0.4.11 is the first release with android.json. Left: check the update from 0.4.11 to the next release on your phone. Builds from before 0.4.11 cannot update themselves.
     - [ ] Sign-in for sync, like Readest: Settings > Account, "Sign in with Google". M5's sign-in, moved earlier (the user, 2026-12-12). Built: the Windows flow (browser, PKCE, Credential Manager), the Android flow (AuthorizationClient), the Account page. Left: your Cloud project (README, "Google sign-in setup"). 2026-12-14: you saw "Readmax has not completed the Google verification process" because the project is still in Testing. Publish app needs a homepage and a privacy policy URL; both are now live, so fill them in on Branding (README step 3) and publish; then the Desktop client ID and secret go into `src-tauri/src/account/google.rs`, and sign-in is checked on Windows and the emulator.
2. **Word meaning on long press** (0.4.12)
   - Hands-on finding (2026-12-12): Moon+, ReadEra and Lithium only hand the word to another app or a web search, which leaves the book. Readest shows a definition in a sheet over the page (Wiktionary, online), with a word list.
   - Sources (researched 2026-12-12):

     | Source                                       | Offline            | Size                                                                        | Licence                                                              | Notes                                                                                                 |
     | -------------------------------------------- | ------------------ | --------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
     | Open English WordNet 2025                    | yes                | about 10 MB zipped (verified, [en-word.net](https://en-word.net/downloads)) | CC BY 4.0 for 2024 (verified, Oxford archive); 2025 assumed the same | Short, plain definitions; no pronunciation                                                            |
     | Wiktionary REST `page/definition`            | no                 | none                                                                        | CC BY-SA 4.0                                                         | Free, no key; Wikimedia calls the endpoint experimental (assumed from third-party docs); rich entries |
     | dictionaryapi.dev                            | no                 | none                                                                        | unknown                                                              | Free, no published rate limit (assumed); community-run, uptime unknown                                |
     | kaikki.org (Wiktionary extracts)             | yes                | 254 MB to 1.5 GB (reports conflict)                                         | unknown for the extracts                                             | Too big to ship whole                                                                                 |
     | Android text actions (`ACTION_PROCESS_TEXT`) | depends on the app | none                                                                        | n/a                                                                  | Leaves the book; Android only                                                                         |

   - Decided 2026-12-12 (DECISIONS.md, "word meaning: ship WordNet in the app"): WordNet 2026 ships inside the app, so lookups work offline from the first one.
   - Built: selecting a word shows a Define bar; the sheet shows meanings by part of speech, most common first, with base forms ("running" -> "run", "mice" -> "mouse"). Checked with the real data in a Rust test.
   - Checked on the emulator (2026-12-12). Released in 0.4.12.
   - [ ] Check on Windows by hand: double-click a word, tap Define.
   - [ ] Wiktionary section when online, credited CC BY-SA (suggestion: decide after using the offline sheet for a while).
   - [ ] Android: "Open in another app" (ACTION_PROCESS_TEXT) in the sheet, for people who use a dictionary app.
3. **Online catalogs** (0.4.13)
   - Decided 2026-12-12 (DECISIONS.md, "online catalogs"): legal catalogs by default (Project Gutenberg, Standard Ebooks, Internet Archive), and the user can add any source, Anna's Archive included. OPDS for catalogs that have it (Calibre, Kavita, Komga too); a browser page plus the Download folder for sources without it.
   - Built so far, 2026-12-13 (DECISIONS.md, "online catalogs: native HTTP"): Standard Ebooks needs a paid login, so the defaults are Project Gutenberg and the Internet Archive.
   - Built: browse and search OPDS 1 and OPDS 2 feeds (Gutenberg and the Internet Archive checked on the emulator), download into a library folder (checked on Windows with a live Rust test, and on the emulator: Gutenberg's Alice EPUB saved into a SAF folder, rescanned with its cover, and opened).
   - [ ] Android: a folder added before 0.4.13 has read access only. Offer to grant write access in place instead of "add it again". Built 2026-12-14: a failed download shows "Allow downloads", which opens the picker at that folder and keeps the new grant, then retries. Verified: unit test for the error check; on the emulator the picker opens at the folder, picking it answers true and keeps the grant, picking another folder answers false. Next: try the button on a phone that really holds a pre-0.4.13 grant.
   - Built: add and remove sources; removed built-ins can be shown again.
   - Released in 0.4.13.
   - [ ] Check on Windows by hand: browse, search, and download a book.
   - [ ] Feeds that need a login (Calibre content server, Calibre-Web, Kavita, Komga, Standard Ebooks for Patrons Circle members), with the password kept in the OS keychain (Windows Credential Manager, Android Keystore).
   - [ ] Decide on plain `http://` feeds on Android: release builds refuse them, and home servers often have no HTTPS (SECURITY.md).
   - [ ] An in-app guide, "Set up your own server", Calibre first.
   - [ ] Check Google Play's policy before the Play release.
   - Checks: a Gutenberg book downloads and opens; a broken feed shows an error, not a blank page.
4. **Library grouping, Readest style** (0.4.14 to 0.4.17). Requested 2026-12-13. Design: `docs/superpowers/specs/2026-12-13-library-grouping-design.md` (approved 2026-12-13). Groups are labels: a book can be in several (the user's choice).
   - Built: Group by switch and tiles (None, Groups, Series, Authors, Tags, Status, Folders), checked on the emulator except Groups and Tags (no shelves or tags there; covered by unit tests). Plan: `docs/superpowers/plans/2026-12-13-group-by.md`. Released in 0.4.14.
   - Built: select several books (long-press on the phone; Ctrl or Shift-click on the PC) and Add to group, Move to group, Remove from this group. Checked on the emulator: long-press, tap to toggle, Select all, Add to a new group, Move to a new group (the emptied group falls back to the tiles), Remove, back ends selecting. Plan: `docs/superpowers/plans/2026-12-13-select-books.md`. Released in 0.4.15.
   - [ ] Check on Windows by hand: Ctrl-click and Shift-click select, Escape ends selecting, right-click still opens details.
   - Built: nested groups by name path (`Fiction/Fantasy`): the tree in the side menu and the picker, subgroup tiles in an opened group, rename and delete of a whole subtree. Checked in the browser at phone width with a mocked library: tiles, Back up the levels, the side menu tree, rename, delete keeping subgroups, a new nested group from the picker. Checked on the emulator (2026-12-13) on the real store: a new `Fiction/Fantasy` from the picker shows `Fiction` as a tile and in the side menu tree; open it, open Fantasy, Android back steps up; rename the implied `Fiction` to `Books/fiction` moves Fantasy with its books; delete keeping subgroups moves Fantasy up; delete with subgroups leaves the books in "Not in a group"; an empty group opens from the menu. Plan: `docs/superpowers/plans/2026-12-13-nested-groups.md`. Released in 0.4.16.
   - [ ] Check on Windows by hand: the side menu tree, rename and delete.
   - Built: drag a book onto a book (new group), onto a group tile, or onto the bar at the top of a group; on the phone a still long-press selects. Checked in the browser at phone width and on the emulator. Plan: `docs/superpowers/plans/2026-12-13-drag-books.md`. Released in 0.4.17.
   - [ ] Check dragging with a real finger on your phone (the emulator's injected touches have no jitter), and with a mouse on Windows.
   - Built: simpler library sections (design `docs/superpowers/specs/2026-12-13-library-sections-design.md`): Recently read first, no Continue reading, a shorter side menu, Online library. Checked at phone width with the mocked library and on the emulator (the order, the side menu). Released in 0.4.16.
   - [x] **Folder groups** (requested 2026-12-14: "drop a book on top of another book and it shows that 4 books preview and can hold books, it should work inside it as well"). Design: `docs/superpowers/specs/2026-12-14-folder-groups-design.md` (approved 2026-12-14). Built on branch `claude/folder-groups`: group tiles with a 2 by 2 cover mosaic at every level, grouped books leave the top level, a path row replaces the tabs, a drop on the middle of a book makes a group again with Manual order (0.4.24 had turned every drop on a book into a move). Checked: unit tests; in the browser at phone width with the benchmark library (tiles, opening a group, the path row, drop zones on a book and on a tile); on the emulator with a debug APK (drag a book onto a book makes a group, the same inside a group, hold a tile for its menu, Back steps up, rename moves a group). Released in 0.4.25.
   - [ ] On the emulator the screen went blank after typing a group name, until a small scroll redrew it. Assumed to be the emulator's WebView not repainting after the keyboard closes, not this change: the screen text was all there, and a fresh start drew normally. Check on a real phone after renaming a group. Not seen on 2026-12-15: after New group with the keyboard up, the emulator redrew at once.
   - [x] **Order and nest group tiles** (requested 2026-12-14: "Ability to reorder groups and grouping groups and put the add group in the + instead of top right and remove 3 dots. also make it so it gives a default name when you group, you can rename by holding, dont say rename and move"). Design: `docs/superpowers/specs/2026-12-14-group-tiles-drag-design.md` (approved 2026-12-15). Built: a tile drags like a book (edges order, middle nests, the up bar moves it out), a `position` column on groups (migration 9), default names (Group, Group 2), New group in the + menu, Rename edits the name only, no buttons in the path row. Verified: unit tests (Rust store, drag plans, tree order, the tile hold, the path row, the rename sheet); in the browser at phone width with a mocked library (order, nest, up a level, a book on a book, New group, right-click Rename); on the emulator with a debug APK and real touch drags (migration 9 on an existing library, a book on a book makes Group with no sheet, a tile to another tile's edge reorders, a still hold opens Rename and Delete, a tile on a tile's middle nests, the up bar moves it out, New group inside a group, the order survives a restart). Released in 0.4.26.
   - [x] **Group tiles inside sections** (requested 2026-12-15: "allow sections and also tile grouping simultaneously, so I can keep common shows in tiles in the section page, Light Novels for example"). Design: `docs/superpowers/specs/2026-12-15-groups-in-sections-design.md` (approved 2026-12-15). Built: with Section by on, a tile shows in every section that holds one of its books; an empty group shows above the sections; a tile dropped on its own copy in another section does nothing. Verified: unit tests (`bookSections` with tiles, tile members, BookViews placing tiles in sections; each failed first); in the browser at phone width with a mocked library, Section by Folders (a book on a book makes Group in Light Novels, tile edge order, nest, right-click Rename and Delete, New group above the sections, a group spanning two sections, the path row inside a group); on the emulator with a debug APK and touch drags, Section by Series (a book on a book makes Group 2 in Saga, hold for Rename and Delete, rename, a tile nested into a tile in another section then shows in both, New group above, open a group and Back). Released in 0.4.27.
   - [x] **PC drag and drop, library feel** (requested 2026-12-19: "allow drag and drop in PC too" and "also improve animation and feel"; the user chose both kinds of drag and the library). Built: a mouse drags on its first move, no hold (`drag.ts`); book files dropped from File Explorer are added from Rust's window drop event, so the page still never sends a path (`books/drop.rs`, `useFileDrop.ts`); books glide to new places, FLIP (`gridMotion.ts`); the dragged copy eases in, shrinks into its target or flies back; drop targets grow. Verified: unit tests (mouse drag failed first; grid motion; drop sorting in Rust; drop messages); on a Windows debug build through real Chromium mouse events (press and move drags at once, a drop on a book makes Group, books glide, a miss flies back and changes nothing, a click still opens the book) and the page's drop overlay and messages from the events Rust sends. Not verified: a real drag from File Explorer (computer control may not drag from Explorer), so the window's own drop event reaching Rust is assumed from Tauri's default `dragDropEnabled`. Try one drop. Released in 0.4.38.
   - [x] **UI polish** (requested 2026-12-16: "fix alignment, add animation, keep preview order consistent, consistent ui, don't make things shift like it does going inside a tile, keep a divider below internet and allow for adding sections custom nameable places, scroll mode bottom stats are overlapping text"). Built on branch `claude/ui-polish`: the group path moved into the app bar (no row pushes the page down), group contents slide in on open and back on going up (`groupMotion.ts`), a tile previews books in its group's own order, empty mosaic places keep the 2 by 2 grid even, a divider below Internet with user-named places that open a group (`places.ts`, `SidePlaces.tsx`, localStorage, not synced), and scrolled text stops above the status line (`statusRoom`). Read as: "alignment" is the mosaic of a small group; "sections ... places" are named shortcuts to groups. Ask the user if they meant otherwise (for example places that point to a folder, or headings in the menu). Verified: unit tests, each failed first; in the browser at phone width with a mocked library (no shift: the search box stays at 77.5 px when a group opens; the entrance plays both ways; add, open, mark and right-click a place; scrolled text ends at 788 px, the status line starts at 795 px); on the emulator with a debug APK and real taps (the search box stays at 78.7 px when a group opens, the path in the bar, Back, the divider below Internet, Add a place for Saga, holding it opens Rename and Remove; holding first also selected the name, fixed with user-select none and checked again). Released in 0.4.31.
   - [x] **Places as sub-libraries, synced; Check for updates** (requested 2026-12-16: "Let add a place be it's own section like Library or All books is, so we can add tiles like nhk and self improvement inside it and also allow to take from all library direction into these sections"; then "All books ... is the main library which shows everything, we can make sub libraries to categorize, ask to name that sublibrary", "Also sync them", and "add check for updates option inside and make the notification to update dismissable"). Built on branch `claude/places-sections`. A place lists groups by path and books by hash and never changes them (`places.ts`, `placesStore.ts`); its page is a `{ kind: "place" }` view with its tiles and books, and a group opened there keeps the place in its path and Back (`useLibraryView.ts`). Filled with + then From your library (`PlacePicker.tsx`), Add to a place on a group's menu or selected books (`ChoosePlace.tsx`), Remove from inside it. Sync: `places-<device>.json` in the Drive app-data folder, newest copy of each place wins, deletes kept as markers (`src/sync/placesSync.ts`), run after positions in each sync and 3 s after an edit. Groups do not sync yet (L1 below), so a place shows a group on another device only when that device has a group of that name. Updates: Check for updates in Settings, About (`UpdateCheck.tsx`); the banner closes, and a closed version stays hidden after a restart. Verified: unit tests (the place model, two fake devices syncing through a fake Drive, the picker, the side menu, the path, the banner), in the browser with a mocked library (a 0.4.31 place became a place holding its group; From your library; Remove from; Add to a place with a new place; About in a dev build), and on a fresh emulator with a debug APK and real taps (Add a place opens it empty, From your library, the path Anime > NHK and Android Back to Anime, long-press menus in the place and on All books, holding the place in the menu). Not verified: sync between two real devices through Drive (the emulator was not signed in); the update check against a real release (dev builds skip it). Released in 0.4.33.
   - [x] **Remove several books at once** (requested 2026-12-17: "Allow me to delete multiple if I select multiple, flexibility should always exist"). The selection bar always offers Remove from library; a sheet asks first with the count, then deletes one by one and starts a book sync (`SelectionBar.tsx`). The old one-book route through the details panel is gone. Verified: unit test that failed first (three deletes, nothing on Cancel); in the browser with a mocked library (Ctrl+click three books, the sheet's text and buttons, three delete calls, the notice). Not checked on the emulator: the same web code as the browser. Released in 0.4.35.
   - [x] **Book hold menu.** Hold or right-click a book for Rename, Ungroup, Remove and More info. The cover info icon is gone. Released in 0.4.43.
   - [ ] **Library redesign** (requested 2026-12-19: a flat All books, an always-present Shelf for groups, groups and books in one hand order, rubber-band and hold-and-slide select, a new drop marker, places ordered by drag with icons). On hold (the user, 2026-12-20). Design: [the library redesign](superpowers/specs/2026-12-19-library-redesign-design.md), with its open questions.
5. **Requested 2026-12-13 (after 0.4.18)**, in the user's words where it matters:
   - [ ] The search box in Online library is cut off. Not reproduced: it shows whole on the emulator at font size 1.0 and 1.3, and in the browser from 360 to 411 px wide. 0.4.19 puts the back arrow and the search box on one row, which gives the box more room. Asked the user for a screenshot.
   - Built: a first pass at redundant text. The Online library back button was a second "Online library" under the title (now an arrow); the Online library intro and the empty group hint are shorter. Released in 0.4.19.
   - [ ] More redundant text: ask the user which screens they mean.
   - Built: hold a group (or right-click on the PC), in the side menu or as a tile, for Open, Rename or move, and Delete. Checked in the browser and on the emulator. Released in 0.4.19.
   - [ ] Online library: keep OPDS catalogs, and add a browser for sites without OPDS ("like Anna's Archive, Z-Library"). Design note written: `docs/superpowers/specs/2026-12-13-website-sources-design.md` (recommends saved sites in your own browser plus "open with Readmax" and a Downloads scan). Waiting for the user: which meaning of "like Anna's Archive" they want, and approval.
   - [x] Readmax on the web, "for easy accessibility". Design note: `docs/superpowers/specs/2026-12-13-readmax-web-design.md`. Option A approved 2026-12-21 ("make web version, notify user with download"): a reader-only page at https://readmax.shiroorkar.com/app/, with a dismissible notice linking to the app download. Verified: unit tests for the web backend (`src/web/backend.test.ts`); in the browser, opened `samples/generated/sample.epub`, turned pages, reloaded, and the book reopened at its page; the notice showed and stayed dismissed after a reload. Option B (library in the browser) is approved, not built: "the full Readmax in a browser" below.
6. **Share my library** (Windows), after catalogs and grouping. Requested 2026-12-12 in a side chat. Design: `docs/superpowers/specs/2026-12-14-share-my-library-design.md`. Released in 0.4.21.
   - [x] Off by default. The phone pairs with an address and a 6-digit code; HTTPS with the certificate pinned at pairing.
   - [x] Serves only folders the user picks, over the home network, as an OPDS feed, read by the catalog code from step 3.
   - [x] A SECURITY.md entry.
   - [ ] Check on Windows by hand: Settings, Share my library, the firewall prompt, and a real phone on the same Wi-Fi. The emulator check (2026-12-14) paired, browsed and downloaded a book from the real server code with a test library, through `adb reverse`; the emulator's `10.0.2.2` route to the PC timed out from this session. The app's settings screen and the Windows store wiring are not yet run.
   - [ ] QR code pairing: the PC shows a QR with the address, code and full pin; the phone scans it (Play services code scanner, or a `readmax://` link). Closes the trust-on-first-use gap.
   - Suggestion, not planned: find the PC by mDNS instead of typing its address.
   - Paused 2026-12-14 before the design note; resumed the same day when the user approved the note in the Share my library session.

## Requested 2026-12-14 (proposed order, waiting for the user's OK)

The user asked for these on 2026-12-14 and for advice on what else to put first.

1. **Search the web for selected text**, like Google's own "Search" on a selection. Built 2026-12-14: Search sits beside Define in the selection bar and takes any selection with a letter or a digit. Rust builds the Google link (whitespace collapsed, at most 32 words and 400 characters, tested in `web_search.rs`); Windows opens the browser, Android a Custom Tab (`WebTab.kt`). Google refuses to load inside another app's frame (assumed), so the results cannot show in a frame of the page. 0.5.13 shows them in a sheet by other means (see "Google search in a sheet").
   - Checked on the emulator 2026-12-14: one word shows Define and Search; Select all shows Search alone; Search opened a Chrome tab with the first 32 words; Back returned to the page with the selection cleared; Define still opens the definition.
   - Released in 0.4.20.
   - [ ] Check on Windows by hand: select a paragraph, tap Search, the browser opens Google.
2. [x] **Smoothness pass.** Screen changes, sheets and page turns with no flash, jump or late frame. Built 2026-12-16 (DECISIONS 2026-12-16, "smoothness pass"): the page strip scrolls as its own layer, so a turn no longer repaints the page (late frames on the emulator 53.8% and 52.6% before, 42.4% and 33.4% after; GPU work per swipe about 3x lower); a book opens without waiting on Drive when it synced under 30 s ago; the page fades in once laid out instead of flashing blank; the Define sheet slides up once with the meaning in it.
   - Verified: unit tests (`foliatePatches`, `sync`, `ReaderStage`, `DefinitionSheet`, each failing first); the browser at phone width with a mock backend (open fade, Define sheet, selection drag, wheel, keys, touch swipes); the emulator with debug APKs (frame timing, traces, screen recordings, swipes and a selection drag on the final build). Emulator numbers, not phone numbers.
   - [ ] Check on your phone: page turns, opening a book, the Define sheet, Book details (no slide on the emulator, judged an emulator raster stall). The list of glitches you see was asked for and not answered yet.
   - Released in 0.4.30.
3. [x] **Internet tab** in the side menu (design: `docs/superpowers/specs/2026-12-13-website-sources-design.md`, approved 2026-12-15; DECISIONS 2026-12-15). Built: saved sites (none preset), each opened in a web view under Readmax's own bar (Close, Back, Reload, Open in browser); a Tauri child web view on Windows, the library plugin's own WebView on Android. Book downloads go straight into the chosen library folder under a cleaned name and the folder rescans; other files are refused.
   - Verified: Rust tests (`internet::name`, `internet::desktop`), page tests (`src/internet`); in the browser at phone width with a mocked backend; on Windows in a debug build driven over CDP (Gutenberg's Alice EPUB saved into the folder and shown in the library, a zip refused, Back, Close, the site's call to a Readmax command refused); on the emulator with a debug APK (the same download into a SAF folder, the zip refused, the side menu hides the site, Android Back steps back in the site and then closes it, the site page has no Tauri bridge).
   - [ ] Check on Windows by hand, and with the sites you use (Anna's Archive and others) on your phone. If one fails inside the WebView (a captcha that loops), Android falls back to "Open with Readmax" (DECISIONS 2026-12-15). Open in browser is there meanwhile.
   - [ ] Once during the Windows check the app went back to Library by itself while a site was open. Not seen again in a minute of watching; the debug window was on the desktop, so a stray click is possible.
   - Not built: tabs, bookmarks inside a site, history, download progress on Windows (WebView2 gives Tauri no progress).
   - Released in 0.4.29.
4. [ ] **Sync: seamless and efficient** (M5). Sign-in with Google is built and waits on the user's Google Cloud project (M5, first item).
5. [ ] **Other sign-in options for sync.** Proposed order: WebDAV (Nextcloud, Koofr; needs no app registration), then Dropbox and OneDrive (each needs a free app registration by the user). Which ones the user uses decides the order.
6. Suggested by Claude, not yet asked for: highlights and notes (M6) before 1.0; the code cleanup splits before the smoothness pass, since the big reader files are where the transitions live; a backup and restore of the library database (one unexplained loss happened in M3).

Later font work: bundle more open fonts (Bitter, Merriweather, Source Serif, Charis SIL, Atkinson Hyperlegible; check each licence first).

## Requested 2026-12-14: Settings, folders and sync

The user: "Move settings to above account. Move folder inside setting. Add sync for account."

- [x] **Settings above Account, Folders and rules inside Settings.** Built: Settings is its own drawer entry above Account; Folders and rules left the drawer and leads the Settings list; Account lost its "App settings" link. `Sidebar.test.tsx` checks the order (failed on the old sidebar). Checked in the browser at phone width with a mock backend, and on the emulator (debug APK, 2026-12-14): drawer order, the Settings list, Folders and rules with its + button, Back from it to Settings, Account with no back button. Released in 0.4.25.
- [x] **Sync for the account** (M5 below). [The sync design](superpowers/specs/2026-12-14-sync-design.md), approved 2026-12-15 ("Turn sync on in this version as well"). Built 2026-12-15: reading positions sync through each device's file in the Drive app-data folder, on by default after sign-in; the Account page has On/Off, Last synced and Sync now; the reader says when another device moved the book. Checked: unit tests, the browser with a mock Drive, the emulator against real Drive with a simulated second device (the note's "Checked" section). Released in 0.4.28. Windows checked on the user's PC 2026-12-15 (below).

## Requested 2026-12-15: books on both devices

The user, after 0.4.28: "sync doesnt work readmax". Checked on their PC and in Drive: sync runs on both devices, but the PC library (6 test books) and the phone share no book, so no place moves. Sync matches books by file hash and carries places only. Asked what they expected, they answered "Books on both devices".

- [x] **Book sync design**: [the book sync design](superpowers/specs/2026-12-15-book-sync-design.md), approved 2026-12-15 with the recommended answers: books in a visible Readmax folder in My Drive (`drive.file`), every book downloads to the phone on Wi-Fi, reader settings stay per device, a delete deletes everywhere.
- [x] B0 Second scope: `drive.file` on Windows and Android when book sync turns on. You: add `drive.file` to the consent screen's scopes in Google Cloud. Released in 0.4.32.
- [x] B1 Drive transfer in Rust: resumable upload, Range download, checksum checks, tested against a fake Drive. Released in 0.4.32.
- [x] B2 Library list: `library-<device>.json` in the app-data folder, merge by newest `updatedAt`, adds and deletes. Released in 0.4.32.
- [x] M1 Main folder: one setting (Settings, Folders and rules); Online library, the Internet tab, Share my library, synced books and Open a file save there. Approved 2026-12-16: books stay when it changes, Open a file copies. Released in 0.4.32.
- [x] B3 Engine: upload new books, download missing ones, deletes, the downloaded-books folder per platform. Released in 0.4.32.
- [x] B4 Account page: first-run prompt with size and free space, progress, mobile-data setting. Choose folders is not built (below). Released in 0.4.32.
- [ ] Choose folders for book sync: today every library folder syncs.
- [ ] B5 Library: cloud mark and size on tiles not downloaded; opening one downloads it.
- [x] B6 Release: privacy policy in readmax-releases first (published 2026-12-16), then the release. Verified on the emulator and Windows against the real Drive (design note, "Checked against the real Drive"). Released in 0.4.32.
- [x] **Everything 1:1** (the user, 2026-12-17: "everything should sync 1:1 and seamless preferably across all devices through the google login and gdrive for now"). The book sync design, "Everything 1:1", approved 2026-12-17: reader settings of taste sync, those that fit the screen stay per device. Released in 0.4.36.
- [x] L1 Groups, tags, hand order, reader settings of taste, look, library view, Online library sources and Internet sites sync through `settings-<device>.json` (`src/sync/settingsSync.ts`), newest change per setting wins. Verified: unit tests (registers, prefs, groups and tags, two fake devices through a fake Drive, Rust apply); on the emulator with a debug APK, the Rust commands through the app's IPC and the library redrawing on a synced group. Not verified: two devices through the real Drive (the emulator is not signed in; the user chose to release without it). Released in 0.4.36.
- [x] Sync direction under Advanced: two-way (default), send only, receive only. The user, 2026-12-17: "sync direction can also be in advanced right? by default we should keep two way, additions are allowed on either sides but deletion will apply to both". Built 2026-12-19: one choice per device (`src/sync/direction.ts`; the book sync design, "Direction"). Verified: unit tests for each engine and the book plan in both one-way directions; on Windows (debug build, signed in to the real Drive), Receive only ran a full sync with a changed library sort and none of the device's three Drive files changed. Not verified: Send only between two real devices. Released in 0.4.37.
- [x] **Sync on its own, within seconds** (the user, 2026-12-19: "autosync instantly and seamless, why do I have to click Sync every time?"). The simple setup design, "Addition, 2026-12-19". A check of the app-data folder (one Drive list) every 20 s while in front, 60 s behind other windows, on return, focus and network back; the full sync runs only when another device wrote (`src/sync/watch.ts`, `useSync.ts`). Page turns go out after 10 s, settings after 3 s. Released in 0.4.39.
- [x] Choose one sync direction for the account in Account > Advanced. See [the sync design](superpowers/specs/2026-12-15-book-sync-design.md#direction). Released in 0.4.39.
- [x] Rename a book and sync its title. Resetting the title restores the book's own metadata. Released in 0.4.39.
- [ ] L2 Custom covers sync through the app-data folder.
- [x] Account shows the number of books waiting for another device to finish uploading. Released in 0.4.39.

## Requested 2026-12-16: simple setup and one Sync switch

The user: "during setup ask for main folder or if possible create a main folder called Readmax by default with ability to change in settings / Simplify sync into one thing, it shares book and progress across with advanced dropdown if u want to customize".

- [x] **Simple setup and one Sync switch**: [the design note](superpowers/specs/2026-12-16-simple-setup-and-sync-design.md), approved 2026-12-16 with the recommended answers. Windows makes Documents\Readmax on first launch; Android asks once, with the picker opened inside a Documents/Readmax it made. Account has one Sync switch, books and progress, with Advanced; signing in turns both on. Autosync (asked 2026-12-17): sync also runs every 5 minutes while the app stays open. Checked on Windows and the emulator (first launch, the picker, the switch states). Released in 0.4.34.

## Requested 2026-12-19: bottom snackbar

- [x] **Messages at the bottom.** "Remove text from top in mobile view, it shifts everything." The library's notice and error lines and the update banner move into one snackbar at the bottom that floats over the page; the reader's sync notice and errors use it too. Released in 0.4.39.

## Requested 2026-12-19: My files as a file manager

- [x] **My files emulates the PC's and the phone's files.** Released in 0.4.41. The user: "My files seems redundant this way. It is supposed to emulate PC/mobile files, so you can add to the Readmax folder, with a more detailed view." [The design note](superpowers/specs/2026-12-19-my-files-design.md), approved 2026-12-20 with the recommended answers: deleting the last copy of a book removes it on every device; the top level shows library folders only. Built: the real folders, read from disk (`src-tauri/src/library/my_files/`, `src/library/files/`); a detailed list (name, type, size, modified, read); open folders; add files, new folder, rename, move and delete on disk, each checked to stay inside a library folder; the library's records follow each change at once; PC deletes go to the Recycle Bin; Android writes through the folder's tree grant (`TreeFiles.kt`), with Allow changes for a read-only folder; a drop on an open folder copies into it. Verified 2026-12-20: Rust tests (store and my_files) and page tests; the Windows debug build in scratch folders (new folder, rename, move to another library folder, folder rename keeps its books, delete to the Recycle Bin, last-copy delete removes the book, paths outside the library refused); the emulator (long press selects, add files through the picker, new folder, rename, move, delete of a folder holding a last copy, Back steps up a folder). Not verified on a device: Allow changes (a picked folder always has write access), Add files and a real drag on Windows (need the real dialog and Explorer).

## Requested 2026-12-20: a clean app

- [x] **Clean app.** "Improve Check for updates button, clean up redundant text, improve settings section, and basically make the app clean." [Design note](superpowers/specs/2026-12-20-clean-app-design.md), approved 2026-12-20. Built: one update card in About (last checked time, dev builds say so, failures in the snackbar); Settings in two groups with Pages and taps and Reading screen merged; rare Text and Folders options under More; shorter text in Settings, Account, Online library, Internet and empty places. Verified: unit tests (update card, update hook, Settings list, Folders scan time; each failed first); in the browser at phone width with a mocked backend (every Settings page, More sections, Online library and Internet text); a Windows debug build over CDP (the real updater: "Up to date. Checked just now.", About row "0.4.39, up to date"); a debug APK on the emulator (Android update check, no Window or Share rows, Pages with volume keys and Keep the screen on). Tagged 0.4.40, whose release run failed (a setup-node cache step on Windows, a Gradle Kotlin cache error on Android); shipped in 0.4.41, which was built on top of it.

## Requested 2026-12-21: quick fixes

- [x] **Percent read on covers.** "Show progress % (optionally disable)." A small tag with the percent on each started book's cover, over the existing ribbon; nothing for unread books. The library view sheet (renamed from Sort and sections) has Show percent read, on by default, synced as `library.showProgress`.
- [x] **+N on big group tiles.** "Show number of books instead of 4th preview, like Google tabs show +2." Over four books, the mosaic shows three covers and "+N" for the rest.
- [x] **E-ink keeps the theme.** "Changing from no ink to ink resets other settings, like turns dark to contrast." The cause: the E-ink On button also set the theme to Contrast, and Off never put it back. Now it changes only e-ink.
- [x] **Online library is Catalog.** Side menu, page title, Add books sheet, back button and the Share my library hint. Internal names (`catalogs`) stay.
- Verified for all four: unit tests (each failed first: `ThemeControls.test.tsx`, `GroupTile.test.tsx`, `BookViews.test.tsx`, `prefs.test.ts`); the browser at phone width with a mocked backend (tags, +3, the switch on and off, Catalog title and menu, Dark kept through e-ink); a debug APK on the emulator as `com.readmax.quickfix` (+3 on a six-book group, 80% and 37% on started books, menu says Catalog, Sepia kept through e-ink On and Off). Released in 0.4.44.

## Requested 2026-12-21: places hold their own groups

- [x] **Places independent of the library.** Released in 0.4.45. "Remove inside a sub-library should only remove from there. Library groups should not affect the sub-library and vice versa." [Design note](superpowers/specs/2026-12-21-independent-places-design.md), approved 2026-12-21 with the recommended answers: copies stop following the library; deleting a book for good stays in More info; no dragging in places yet. Built: a place keeps its own groups (`folders` in `places.ts`), shown through stand-in rows so the library's tiles work unchanged; group actions in a place go through `organizer.ts`; Remove in a place takes a book out of that spot only; older places copy their library groups in once the library loads, keeping their time. Verified 2026-12-21: unit tests (`placeGroups.test.ts`, `SelectionBar.test.tsx`, `PlacePicker.test.tsx`; each failed first) and all 463 page tests; the browser at phone width with a mocked backend (migration, Remove in a place group, Rename in a place, Add to group in a place, a library rename leaving the place alone; no Rust call from a place action); a debug APK on the emulator under its own id (migration of a 0.4.43 place, hold and Remove in a place group leaves the library's group and books as they were, a library group rename leaves the place's group).

## Requested 2026-12-21: settings look, lean sync, device names

- [x] **Font chips readable.** "Fix color": the Text page's font chips drew near black on the dark card. The cause: a button takes the system text colour unless told otherwise. Font chips and colour swatches now inherit the theme's ink. Released in 0.4.47.
- [x] **Even rows.** "Fix gap": Pages status-line rows were taller and further apart. Every settings row now has one height and padding. Released in 0.4.47.
- [x] **Lean Account > Sync.** One Sync switch with a status line ("Synced 2 min ago - 312 books, 1.2 GB in Drive"); Advanced holds Books and Direction with a few words each; Sync now is a small button; "Books are not synced on this device." when books are off. The internals paragraphs and the Gmail and Photos note are gone. The Progress and settings switch is gone: that data is small and is the point of sync, so only books (Drive space, mobile data) need their own switch. Released in 0.4.47.
- [x] **One settings look.** Every Settings and Account page uses rounded cards with thin dividers, one row height, one heading style, and a capped column on a PC (`src/settings/Section.tsx`). No option added or removed beyond the Sync change. Released in 0.4.47.
- [x] **Device names.** Each device writes `device-<id>.json` (model from the WebView's user agent on Android, the PC name on Windows, "test build" for debug builds or another app id). Account lists devices by name with last seen and "This device"; tap to rename (`names.json`) or remove (deletes that device's files; it comes back if it syncs again; this device and the main device cannot be removed). Devices not seen for 30 days sit under Older devices. Direction uses the same names. Released in 0.4.47.
- Verified for all five: unit tests (`devices.test.ts` against a fake Drive for naming, old devices, removal and publishing; `SyncSection.test.ts` for the status line; each failed first) and all 517 page tests; the browser at phone width, dark and light, with a mocked backend (chips take the theme ink, rows 56px or 62px with a help line, Account layout, rename, Older devices, removing an old device deleted exactly its two files, this device published "Pixel 8" from the user agent); a debug APK on the emulator as `com.readmax.quickfix` (chips readable in dark and light, even Pages rows, `device_info` says test build, the user agent carries the model). Not checked on the emulator: the signed-in Account page (the emulator has no Google sign-in).

## Requested 2026-12-19: feature gaps, F1

- [x] **Open with Readmax.** Released in 0.4.47. A book from Telegram, Gmail, a browser download or File Explorer opens straight in Readmax. Built: Rust takes the sources itself (`src-tauri/src/books/incoming.rs`): the Windows command line and the single-instance hand-over, or Android VIEW and SEND intents caught in `LibraryPlugin.kt`; only `content://` URIs from other apps, only book names. The book opens in the reader, which offers Add to library (a copy into the main folder) when it is in no library folder. The installer adds Readmax to Open with for EPUB, PDF and CBZ without taking the default (`src-tauri/windows/open-with.nsh`).
  - Verified 2026-12-21: Rust tests (`books::incoming`; the own-provider and flag rules were broken on purpose and the tests failed) and page tests (`src/library/incoming.test.ts`, `useAddOffer.test.tsx`, which failed against the old once-only offer). Windows debug build over CDP: started with a book argument, the reader opened it; a second launch from another folder with a relative path and a `.txt` handed over to the running window (the book opened, the `.txt` left out); a missing path said `Could not open Ghost.epub.`; Add to library copied into a scratch main folder. The NSIS hook in a test install: `.epub`, `.pdf` and `.cbz` gained `Readmax.Book` under OpenWithProgids, the `.pdf` default stayed `PDF document`, and uninstall removed every entry. Emulator, debug APK as `com.readmax.openwith`: a tap in Files on a book (cold start, VIEW), a share from Files (SEND) and a second share while running (`onNewIntent`) each opened the book; Add to library copied the shared CBZ from the Downloads provider into a picked folder.
  - Not verified: Explorer's Open with menu by eye (the registry was read instead), real Telegram and Gmail (not on the emulator).
  - [x] Follow-up: the emulator's WebView 113 could not open EPUBs at all (`Object.groupBy` in `vendor/foliate-js/epub.js`, Chrome 117+). Released in 0.5.12: a polyfill (`src/util/groupBy.ts`).
  - [ ] Suggestion: PDFs on WebView 119 to 144 fail only for want of a few small functions (`Map.getOrInsertComputed`, `Uint8Array.toHex`, `Promise.try`, `URL.parse`). Adding them in the page and in the PDF.js worker would lower the limit.
  - [ ] Follow-up: on Android a book opened from another app and not added keeps its library record; once the sender's grant ends it shows as missing.

## Requested 2026-12-21: more book formats

- [x] **L4: open MOBI, AZW3 and FB2** (feature-gaps list, top ten). Released in 0.4.48. Built: MOBI, AZW, AZW3 (KF8) and FB2, plus FBZ (a zipped FB2), in every format list (folder scan and rescan, Add books, drag and drop, the pickers, My files, Internet downloads, the web version). Rust reads title, author and cover (`library/meta/mobi.rs` from the EXTH block, `fb2.rs` from title-info, windows-1251 too); hashing and book sync are format-agnostic. A Kindle file locked with DRM, or a KFX file, opens to a message that says so (`reader/engine/kindle.ts`). A NaN position fraction that foliate-js reports on a MOBI's first relocate now reads as 0. Verified 2026-12-21: Rust tests (meta readers, walk, scan import; walk and scan failed first) and page tests (formats, messages, the DRM check); the web reader in the browser (AZW3 from Gutenberg, a generated MOBI6, FB2, FBZ and a DRM-flagged AZW); a Windows debug build over CDP (folder import of all five with title, author and Rust-made covers, each opens, My files shows their types, the locked one shows the message); a debug APK on the emulator (the same five through the Android folder picker, covers shown, each opens, the message). Not verified: book sync of these files through Drive (throwaway builds are never signed in), and picking one with Open a file on Android. Cover images did not show in the Windows debug build for any format, EPUB included; the cover files were written, and they show on Android.
  - Open with Readmax takes them too: the installer's Open with list and the Android filters. Android calls AZW, AZW3, FB2 and FBZ `application/octet-stream`, so a second VIEW filter matches that type by file name; Share has no name to match and takes octet-stream as a whole, and Rust refuses non-books. Verified 2026-12-22: a tap in Files on each of the five files opened it (API 34 emulator), `setup.bin` does not offer Readmax, and a Windows debug build opened each from its command line. Not verified: the pathPattern fallback before Android 12, a real share of these files, and apps whose links hide the file name (they offer Readmax only when they send a real type).
- [ ] Catalog still lists only EPUB, PDF and CBZ links (`BOOK_TYPES` in `src/catalog/feed.ts`). Add MOBI and FB2 if a catalog offers nothing better.
- [ ] Find why covers do not show in a Windows debug build run with another identifier (`asset.localhost` image loads fail; seen 2026-12-21).

## Requested 2026-12-22: several files, add from library in groups, order in places

"Ability to select multiple files instead of one at a time when adding book / Ability to add from library inside groups as well / Ability to reorder drag and drop inside sub library". No design note: each is the existing behaviour in one more spot. Defaults chosen: dragging in a place does what it does in All books (order, drop on a book to group, drop on a tile), all inside the place; unticking a book in a group's sheet takes it out of the group (in a place, to the place's top level, as Ungroup).

- [x] **Several files at once.** Released in 0.4.50. Add books opens the picker for one or several files (Windows dialog, Android `pickBooks` with a lasting grant for each). One bad file does not stop the rest; the snackbar names it.
- [x] **Add from library inside a group.** Released in 0.4.50. In a library group or a place's group, + offers From your library: books only, the group's own ticked.
- [x] **Order inside a place.** Released in 0.4.50. Drag to order books and tiles, drop on a book to group, drop on a tile, all inside the place. Book order and tile order are kept in the place (`order`, `folders` order), so they sync with it.
- Verified for all three 2026-12-22: unit tests (`organizer.test.ts`, `placeGroups.test.ts`, `PlacePicker.test.tsx`, Rust `a_failed_pick_names_the_file`); the browser with a mocked backend (a failed file named, group fill, order of books and tiles, drop to group); a debug APK on an emulator (the system picker took four files in one go, all still open after a force-stop; touch drags ordered a book and a tile and put a book in a group; From your library in a place group; the library's groups stayed empty); the installed 0.4.50 on Windows (the dialog took an EPUB, MOBI, AZW3 and FB2 together, listed AZW, FBZ and PDF too, and Cancel added nothing). Not verified: the order syncing between two real devices.

## Requested 2026-12-22: switch account

- [x] **Switch account and bring the library along.** Released in 0.4.51. "Ability to change mail and transfer sync smoothly." [Design note](superpowers/specs/2026-12-22-switch-account-design.md), approved 2026-12-22 with one change: ask before merging into an existing library. Built: Account > Switch account (`src/settings/SwitchAccount.tsx`, `src/sync/switchAccount.ts`); the chosen account is held apart until the user goes on (Rust `account_switch_*`, Android `google_choose_account` and `account` on `google_authorize`); other devices' files are copied; `moved.json` in the old account tells devices still there. Changed while building (the note, "Built differently"): nothing is revoked at Google, sync is held during the switch, and an account that only takes changes from another main device is refused.
  - Verified 2026-12-22: page tests (`switchAccount.test.ts` with two fake accounts, `SwitchAccount.test.tsx`, `google.android.test.ts`, book sync into an empty account uploads each book once and deletes none, MOBI, AZW, AZW3, FB2 and FBZ too; places arrive with their order) and Rust tests (the held account); the browser at phone width; a debug APK on an Android 17 emulator with Google's answers faked in the app (Cancel changed neither Drive, Merge kept both libraries and left the marker, the library notice shows). Android's account picker opens without a permission; with no account on the device it goes to Google's add-account screen, and backing out counts as cancelled.
  - Not verified: a real move between two Google accounts (no second account to test with), the picker's list with accounts on the device, and the Windows browser sign-in during a switch.

## Requested 2026-12-22: customize places, one count per group, main folder in My files

The user: "option to sort the sub libs maybe instead of add, keep customize where we can choose to add, sort, etc? / remove for example 7 books since it says +4 already in groups / ability to select which folder to keep as main inside my files instead of settings".

- [x] **Customize places.** Released in 0.5.0. In the side menu, in place of Add a place: order (drag the handle, or arrow keys), rename, icon, delete, add. The menu position has its own time (`placedAt` in `places.ts`), so a reorder on one device and an edit of a place on another both survive a sync. A device on an older version keeps the order and icon it receives but does not show them.
- [x] **One count per group tile.** Released in 0.5.0. No book count under the name at any size: up to four books every cover shows, past that the tile says +N. The cover button still reads "Open group Growth, 7 books" to a screen reader.
- [x] **Main folder in My files.** Released in 0.5.0. The options of a library folder have Set as main folder; the setting is gone from Settings, Folders. Only library folders qualify, not folders inside them: Android gives lasting access to the folder picked in the system picker, and the main folder is stored as a library folder. Another folder is added with + first. On Android a folder added before 0.4.13 is read-only until Allow downloads is used, as before.
- Verified for all three 2026-12-22: page tests, written first (`places.test.ts`, `placesSync.test.ts`, `Sidebar.test.tsx`, `GroupTile.test.tsx`, `MyFiles.test.tsx`, `FoldersView.test.tsx`); the browser at 390 and 1100 px with a mocked backend; the emulator for Customize (touch drag, arrow keys, Back) and for the main folder, with two folders granted in Android's picker. Not checked: the order between two real devices.

## Requested 2026-12-22: Catalog inside Internet

- [x] **One Internet page.** "merge catalogue into internet with navigation for each". [Design note](superpowers/specs/2026-12-22-internet-catalogs-design.md), approved 2026-12-22. Released in 0.5.1. Built: a Websites | Catalogs switch, remembered per device; one list look (`LinkList.tsx`) with Rename and Remove in a menu, and sheets to add or pair; Catalog gone from the side menu; the synced data unchanged. Fixed on the way: Back left the page instead of stepping back in a site that was still open, and the site's bar named the wrong page after a return.
  - Verified 2026-12-22: unit tests (each failed first); the browser at phone and PC width with a mocked backend; a debug APK as `com.readmax.internet` on the emulator with no account (add, open, rename and remove a site; Back in a site and in a feed; Gutenberg search and a download into Documents/Readmax; hide and show a built-in catalog; the part kept after a restart).
  - Not verified: pairing with a real PC from the new sheet, and the Windows app itself (no debug builds there; its web view code did not change).

## Requested 2026-12-22: e-ink off without a refresh, fix misalignments

The user: "turning ink off causes refresh animation, make it seamless" and "also fix all misalignments".

- [x] **E-ink off.** Released in 0.5.2. `html.eink` used `animation: none`. Taking it away gave every element its animation back, and CSS plays an animation again when its name returns, so the whole book screen and the open sheet faded and slid in. Now e-ink mode only takes their time away (0s). `applySettings` also sent foliate every attribute and stylesheet on each change, which laid the book out twice; it now sends what changed.
- [x] **Alignment.** Released in 0.5.2. Shared values instead of single nudges: `--row-pad`, `--row-icon` and `--row-gap` (search field, My files), `--sheet-pad` and `--sheet-row-pad` (sheets), `--inset` (Settings cards). The Internet page from 0.5.1 picks them up unchanged.
- Verified 2026-12-22: `einkSwitch.test.ts`, written first; Edge with real frames before and after (opacity fell to 0 before, stays 1 now; two black flashes in 10 turns with e-ink on, none with it off); every screen at 390 and 1280 px, light and dark, and 360 px for overflow, with a mocked backend; the e-ink switch and four screens again in Chrome on the Android emulator. Not checked: an installed build, or a real e-ink panel.

## Requested 2026-12-22: library problems and a stricter duplicate check

The user: "keep duplicates somewhere else, maybe like conflicts inside settings which show stuff like error dups missing etc" and "dups auto prevented if it already exists in readmax but using a stricter check rather than only name (should we?)". Design, approved the same day: [library problems](superpowers/specs/2026-12-22-library-problems-design.md).

- [x] Settings > Library problems, with counts, and the full-file check on every way in. Released in 0.5.4.
  - Verified 2026-12-22: Rust and page tests, with two devices and a fake Drive for Keep one copy, and the upgrade of a schema 12 library with ten books; the browser at phone and PC width with a mocked backend; a debug APK as `com.readmax.problems` on the emulator with no account (Keep one copy on equal and on differing files, Choose one with its reading place, Add books and two downloads of books already there, a book that will not open, Locate with a wrong and the right file).
  - Not verified: drag and drop, the Recycle Bin and the Internet tab's own downloads in the Windows app (no debug builds there), and Keep one copy with two real devices.
- [ ] Left out on purpose: getting a missing book back from Drive with a button, matching one edition across formats by its text, and rescanning files outside the library folders.

## M5: Sync (v0.6.0)

Research done 2026-12-12: see DECISIONS.md, "sync research (M5)". Free, no verification needed, newest page turn wins.

- [x] You: create the Google Cloud project and the Desktop client. The client lives outside git, in `~/.readmax/google-client.env` (build.rs).
- [x] Sign-in: on the emulator, sign-in works with the maintainer's account, and later `authorize()` calls return a token with no prompt (sync ran on every return to the app, 2026-12-15).
- [x] Sign in on Windows and sync once, by hand. Verified 2026-12-15 on the installed 0.4.28 through WebView DevTools: a refresh token in Credential Manager, this PC's `positions-<device>.json` in Drive, and the phone's file downloaded and cached.
- [ ] Research still open: CFI drift. Does a CFI saved on the phone land on the same paragraph on the PC? Test with one book on both before trusting the text-snippet fallback.
- [x] Google Drive app-data folder: list, read and write each device's file (`src/sync/drive.ts`).
- [x] One file per device, merge on read (built as a whole-file snapshot, not an append-only log; see the design note, "Built differently").
- [x] Position sync: newest wins; a notice with a way back or a way there on a jump of 2% or more.
- [ ] Suggestion: warn when a device clock is far off. `fetch` cannot read Google's `Date` header across origins (assumed), so it needs another time source.

Proposed milestones, from [the sync design](superpowers/specs/2026-12-14-sync-design.md) (waiting for approval). Each ends with a test build, checked on the emulator and Windows:

- [x] S0 Sign-in works: Android verified on the emulator and the user's phone (its file is in Drive); Windows verified on the user's PC (above). The client is baked in at build time, not committed.
- [x] S1 Drive files: list, read and write this device's `positions-<device>.json`, tested against a fake Drive (`engine.test.ts`) and real Drive on the emulator.
- [x] S2 Merge: newest `updatedAt` wins, a tie keeps the local place; unit tests in `deviceFile.test.ts` and `store/sync.rs`. No `seq`.
- [x] S3 Sync engine (`src/sync/`): pull at launch, on return and before a book opens; push 30 s after page turns, on close and when the app hides. State in localStorage, not a `sync_state` table.
- [x] S4 Account page: On/Off, Last synced, Sync now, error texts. No device name setting.
- [x] S5 Reader notices instead of a prompt (design note). The CFI drift check with one EPUB on two real devices is still open (above).
- [x] S6 Privacy policy updated in a local clone of readmax-releases (sync described, the EPUB snippet named); pushed with the 0.4.28 release. Released in the 0.4 line (the user wants sync in the next version), not as 0.6.0.

## M6: Annotations (v0.7.0)

- [x] EPUB footnote popups. Released in 0.4.42.
- [x] R5 footnotes, the rest: endnotes and rearnotes, EPUB 2 notes found by their target (aside, notes list, short note with a back-link, empty anchor), Go to note, inline EPUB 3 footnotes hidden. Test book: `npm run samples` writes `footnotes.epub`. Released in 0.4.52.
- [x] **Bookmarks (R2).** Released in 0.5.10. Built 2026-12-24 ([design](superpowers/specs/2026-12-23-bookmarks-and-search-design.md)): icon, ribbon, Bookmarks tab in Contents, sync file `marks-<device>.json`, schema 15. Page tests cover sync between two devices, removals, each direction and a join. Checked in the browser (web build) at phone and PC width with EPUB, FB2, PDF and CBZ, paged and scrolled.
  - Rust tests and Windows clippy pass, 2026-12-25. A schema 14 library made by a test keeps every row of every table in schema 15.
  - A lost library file gets its bookmarks back from Drive, for each sync direction (page tests, three failed first).
  - Clippy for Android passes. On the Android 17 emulator, 2026-12-25, with debug APKs and no Google account:
    - An update from 0.5.9 kept every row of every table (7 books, 2 groups, tags, a changed title, 2 places, 2 read marks, the library id) and made `readmax.db.v14.bak`.
    - With real taps: add, remove, Undo, the list, jumps and the ribbon, in Pages with EPUB, PDF, CBZ, AZW3 and MOBI, and in Scroll with EPUB (without Undo there).
    - Found and fixed: a jump to a picture page showed a blank page, and a jump into another chapter saved a place one page early.
- [x] **Search inside a book (R1).** Released in 0.5.11. Built 2026-12-24, same design note, code in `src/reader/find/`. Checked in the browser at phone and PC width with EPUB, FB2, PDF (a scan and a half scan too) and CBZ. The 249 KB sample novel takes about 65 ms on this PC.
  - On the Android 17 emulator, 2026-12-25: the keyboard leaves the results in view, and Back closes it first. Marks, stepping and the way back work with AZW3 and in Scroll with EPUB. PDF finds and marks. A comic has no icon.
  - Still to do: MOBI by hand, speed on a real phone, and how the marks look in e-ink mode.
- [ ] EPUB highlights and notes, per-book annotation list.
      Reuse the `marks` table, the sync file and the Contents tabs. Clear `readmax.sync.marksRead` once in that version: an older one skipped the highlights in files it had read.
- [ ] Annotation sync, merged as a set by ID.

## Requested 2026-12-22: the moved Readmax folder

Released in 0.5.3.

The user moved the Readmax folder into another Drive folder on 2026-12-21, and a PC that signed in the next day made a second one. The PC then waited forever for books already in the first.

- [x] Find the folder anywhere, use the oldest on every device, list books from all of them. Checked in the browser with a fake Drive holding two folders. Not checked on the user's Drive.
- [x] An X on each device row, with a confirm.
- [x] Only a copy that Google reports as trashed counts as a delete. A missing one uploads again. Tests: an empty list, a partly missing one, a trashed copy, a hidden folder.
- [x] Sign-out no longer revokes Readmax's access; it links to Google's permissions page. Checked on the emulator with a stand-in sign-in. Unknown: whether revoking really hides the old folder from Readmax (one old report, not tested).
- [x] A single book moved out of the Readmax folder in Drive uploaded again, which left two copies. Released in 0.5.12. Built: books are listed by Readmax's own mark, not by folder. Checked in the Android app with a fake Drive, 2026-12-25: a moved copy is not uploaded again, and nothing is deleted or trashed, also when the copy is gone from the list. Not verified: a real Drive account.

## Requested 2026-12-22: books waiting for another device

The user, on "12 books waiting for another device to upload.": "what is this? why isn't it automatic?" See [the design](superpowers/specs/2026-12-22-waiting-books-design.md).

Released in 0.5.5.

- [x] Say which device the books are on, and what holds them. Built 2026-12-22, checked in the browser with a fake Drive.
- [x] Do not count empty entries, or books only on a device not seen for 30 days. Built 2026-12-22, checked the same way.
- [x] A sync direction for each device, set in its row from any device. Built 2026-12-22, checked in the browser with a fake Drive at phone and PC width. Not checked with two real devices.
- [x] Android: finish uploads with Readmax closed. The "run at startup" permission was allowed 2026-12-22.
  - Verified 2026-12-22 on the Android 17 emulator with no Google account: the job stays queued with Readmax closed and after a restart, does not start on mobile data alone, and starts on Wi-Fi in a new process without the page. Without an account it stops and keeps its list. Turning it off cancels it. Unit tests cover how a run ends (`UploadRunTest.kt`).
  - Not checked: a real upload to Drive from the job, and a real phone, whose maker may hold background work back.

## v1.0.0: daily driver

- [ ] A week of real reading on the phone and the PC. Every bug found gets a regression test.

## Reader follow-ups (found in M2, not yet scheduled)

- Automate the in-app checks done by hand in M2 (CSP blocks the scripted EPUB; EPUB, PDF and CBZ open; position restores) as a script that drives the app over WebView2 remote debugging, and run it in CI.
- `tauri dev` does not apply the CSP (Tauri loads the Vite page directly), so book scripts run in dev builds. Find a way to enforce it in dev, or keep dev for trusted books only.
- `read_book` sends the whole file over IPC. Fine for books; a 500 MB PDF would sit in memory twice. Stream it if large PDFs feel slow.
- [x] Open MOBI, AZW3 and FB2 too. Built under L4 (Requested 2026-12-21: more book formats).
- [x] Drag a file onto the window to open it. Rust must register the dropped path, not the page. Built as adding, not opening (2026-12-19, below).
- Progress slider, PDF zoom beyond the two fit modes, dark mode for PDF and comic pages.
- In two-page spreads the bar shows one page number; show both.
- Reader defaults: about 65 characters per line; light, sepia and dark themes that follow the system; a progress line that cycles page, percent, time left in chapter and time left in book.
- Research: typography. Hyphenation in a WebView (CSS `hyphens` per language, or Hyphenopoly), justification quality, bundled OFL fonts, dyslexia-font evidence, CJK and RTL text. Decides: which fonts and defaults ship.

## Library follow-ups (found in M3, not yet scheduled)

- A file opened with "Open a file" on Android keeps its read grant forever. Release it when the book leaves the library (for example "Remove from library" on a book that is still on disk, which does not exist yet).
- Watch for another unexplained loss like the M3 dev database wipe (see DECISIONS.md, 2026-12-11 M3 library design). If it happens, keep the database, WAL and backup files before relaunching, and replay the WAL commit by commit.
- Books opened with "Open a file" have no library folder. They are never rescanned or watched, so a change on disk shows only when the book is opened.
- PDFs over 64 MB skip the page-count rule. A streaming page count (read only the trailer and page tree) would cover them.
- Edit a book's title and author in the details panel (the store already supports it).
- An "inbox" folder: Readmax watches it, hashes each new book, reads its metadata, and moves it to Author/Series/NN Title in the library. A book whose hash is already in the library is skipped. (User idea.)
- "Next in series": suggest the next unread book of a series you are reading. (User idea.)
- Pick a cover image by hand, and a "regenerate covers" action.

## From the 2026-12-14 research

Findings: COMPETITORS.md ("Top 10 pains", "ReadEra deep-dive") and DECISIONS.md (2026-12-14).

- [ ] Virtualize the library grid. At 10,000 books a search keystroke takes 0.5 s on the PC and 2.6 s at a quarter of its speed. Folder groups (above) shrink the top-level grid, but a group or a search can still hold thousands.
- [x] Delete a book's cached cover when the book is pruned. Released in 0.5.12. Checked in the Android app, 2026-12-25: removing a folder deleted the cover of an unopened comic and kept the one with a saved place. Covers left by books pruned before this stay in the cache folder.
- [ ] Before asking ReadEra users to switch: backup and restore of library data in one file (suggestion).
  - A restore must remove `library_id` from the restored database's `settings` table, so it gets a new id (`Store::library_id`). With the old id, a group made since the backup counts as deleted, on every device.
  - A restore must also handle old book deletes. A book deleted before the backup and added again after it counts as deleted once more. If no other device lists it, its Drive copy goes to Drive's trash (checked with `planBookSync`, 2026-12-24).
- [x] Open MOBI, AZW3 and FB2 (also under Reader follow-ups; ReadEra users expect them). Built under L4, below the 2026-12-21 quick fixes.
- [ ] "Find cover" for one book through Open Library (suggestion). Needs a project contact address for the User-Agent: you choose it.

## Code cleanup (found 2026-12-13)

Line counts from `git ls-files | xargs wc -l` on 2026-12-13. Each split is its own commit, with no behavior change; tests stay green.

- [ ] Split `src/library/ui` (28 loose files on 2026-12-14, over the 20-file limit) into subfolders by purpose.
- [x] Split `src/reader/ui/ReaderScreen.tsx` (391 lines, over the 300-line limit): text selection is in `useTextSelection.ts`, taps, keys and swipes in `useReaderInput.ts` (2026-12-24).
- [ ] `displayPath` in `src/library/library.ts` decodes Android URIs with its own `decodeURIComponent`, which gives up on a malformed escape. Make it use `readable()` from `grouping.ts` and add it to `androidPaths.cases.json`.

## Release follow-ups (suggestions)

- [x] **Move releases into readmax** (DECISIONS.md, 2026-12-17). Pages and the Google Branding URLs switched; 0.4.36 was the bridge release; the older releases were copied into readmax and readmax-releases was deleted, all on 2026-12-17.
- [ ] Move the release builds to GitHub-hosted runners, now free for a public repo, so a release no longer needs this PC online. Needs the Google client values and the signing keys as secrets.
- [x] **Test builds get their own Google sign-in on Windows.** Approved by the user. Released in 0.5.7. The sign-in entry, data folder and books folder follow the app identifier; a debug build with the real identifier runs as `com.readmax.app.debug`. Verified: Rust tests (`identity`, `account::token_store`; four failed first), among them that the installed app's entry name is unchanged. Also verified 2026-12-25: a Windows debug build as `com.readmax.check` started signed out, with its own data and books folder, and the real library and sign-in entry stayed the same. Not run: a debug build with the real identifier.
- [x] The homepage (`site/index.html`) said sync was "on the way"; sync shipped in 0.4.32. The new sync, privacy and Windows update lines were approved by the user on 2026-12-26. Released in 0.5.12.
- [x] The privacy policy (`site/privacy.html`) said Readmax "does not put notes or settings in your Drive", and that books sync only once turned on. Corrected page approved by the user and live since 2026-12-26 (d1b82a4). It now also covers web pictures in books, the Internet tab, Share my library, the web version, backups, and how to delete the hidden Drive folder (Google's help, not tried on an account).
- [ ] Suggestion, not approved: stop books from loading pictures from the web. Add `csp="img-src 'self' blob: data:"` to foliate's two book frames (`scripts/lib/foliatePatches.ts`), and drop `https:` and `http:` from the web version's `img-src` (`scripts/lib/webCsp.ts`). Each blocked every web picture in a scratch copy of the web build (EPUB, FB2). Not tested: the apps, MOBI and AZW3. The privacy page's "Pictures in books" item changes with it.

- Research before any public release: a trademark and store search for "Readmax" (US, EU, India, Google Play, Microsoft Store). Renaming late is costly.
- Research: import from rivals. Backup formats of Moon+ (.mrpro), ReadEra and KOReader (`.sdr` sidecar folders): can Readmax import positions, highlights and shelves in one step? Possibly the strongest growth lever.
- Research: distribution (Play Store requirements, F-Droid rules, Microsoft Store against the NSIS installer, code-signing options such as Azure Trusted Signing or SignPath for open source).
- Research: the app licence (GPL, MPL, MIT or source-available) and what each means for forks and a paid store version. Feeds "Choose the app's own license" below.
- Research: pricing (one-time, pay what you want, donations, a Pro unlock) against Moon+ Pro, ReadEra Premium and Readest, and store fees.
- Research: privacy paperwork for a free app whose data stays in the user's own Drive (GDPR, Play data safety form). The privacy policy itself is live (DECISIONS.md, 2026-12-14, "homepage and privacy policy on GitHub Pages"); update it when sync ships, and whenever Readmax starts talking to a new service.
- Research: launch. How Readest and KOReader grew, and what 30-second demo convinces people.
- Watch Readest every month (roadmap, releases, open issues) for anything that changes Readmax's edge.

- Code-sign the Windows installer so SmartScreen stops warning. Needs a paid certificate, so it waits for the public release and your OK on the cost.

## After 1.0 (suggestions, in priority order)

- Raised by the user 2026-12-12, not yet decided: a link to Notemax (export highlights and notes in an open format, after M6 annotations); a community (shared shelves, reviews), which first needs hosting, moderation and a policy on pirated sources.
- WebDAV and OneDrive sync providers.
- PDF annotations saved into the file, PDF margin crop.
- Comics: RTL manga, spreads with cover offset, webtoon strip, crop borders, CBR and CB7. On hold (user, 2026-12-12): the focus is text books first.
- Global annotation library with Markdown and Obsidian export.
- System TTS. (Dictionary lookup moved up to "Requested 2026-12-12".)
- Online metadata fetch (Open Library, Google Books).
- Reading statistics for every book, sideloaded included: time read, pace, streaks, books finished. Kindle keeps almost none, and Kobo's cover only its own store.
- Book suggestions from your reading history, computed on the device, optionally with Open Library or Hardcover data. Free tiers only, no paid LLM. Research first: on-device methods and the terms of any rating source. (User idea.)
- Mods, so users can add Moon+'s long tail themselves. Three tiers, safest first: (1) styles and settings: custom book CSS, user fonts, tap zones and gestures, and a raw JSON editor for every option in an advanced/developer page; (2) add-ons without code: dictionary lookups as URL templates (e.g. `https://en.wiktionary.org/wiki/{word}`), OPDS catalogs, highlight export templates, color presets; (3) script plugins: JS in a sandboxed iframe with no access to files or the Drive token, talking to the app through a small message API, with permissions asked at install. Tiers 1 and 2 after 1.0; tier 3 is research first and needs its own docs/SECURITY.md entry (mods must never reach the sync token or the file system). (User idea.)
- Research before these: PDF quality (large scanned PDFs, margin crop, reflow without AGPL code, OCR layers); comics (webtoon scroll, RTL manga, spreads, CBR without the non-free UnRAR licence); TTS and accessibility (offline system voices, screen readers in foliate-js, WCAG contrast per theme).
- PDF reflow (spike first), end-to-end encrypted sync, KOSync compatibility, Boox refresh control, OPDS and Calibre import.
- Choose the app's own license before any public release.

## Requested 2026-12-22: choose whose library to use at sign-in

The user: "even if we logout, whatever was saved remains, so we can log in with new acc and it saves to that with an opening screen to use local, or that account's sync (if it has)" and "transfer sync to another acc option as well add". See [the design](superpowers/specs/2026-12-22-sign-in-choice-design.md), approved 2026-12-22. Released in 0.5.6.

- [x] Signing out keeps everything on the device. Tests cover it.
- [x] The opening screen, the kept-out list with its buttons, and no deletes across accounts in either direction, Switch account included. Built 2026-12-22 (page code only), tests first against a fake Drive with two accounts.
  - Checked in the browser with that fake Drive, at phone width (Android sign-in path) and PC width (Windows path): Cancel, all three choices, both buttons, sign out and back in, a move to an empty account, and a first sign-in to an empty one.
- [x] Move to another account and Sign out as rows in the first Account card.
- [x] Checked on the Android 17 emulator without a Google account (a stand-in for Google's replies, the real upload job): the job and its list go at a sign-out and before the question, stay gone after a restart, and come back only after the answer, for the new account.
- [x] Updating from 0.5.5: checked in the browser with 0.5.5's own page code signing in first, then this version on the same storage. Still signed in, no question, books and deletes sync both ways.
- [ ] Known limit: the app killed within about a second of a sign-out or a join on Android forgets it, and is as it was before. On Windows a power cut in that moment could keep the new account but lose the choice (assumed, from how the page's storage is written; not tested).
- [ ] Not checkable here: a real sign-in with two Google accounts.

## Requested 2026-12-23: feature gaps R6 and R10

Released in 0.5.8.

- [x] **Book theme like the system (R6).** Theme offers One theme or Like the system, with one theme for light mode and one for dark mode. It is a separate synced setting (`systemTheme`), so `theme` keeps a name that older versions know, and nothing is sent until someone chooses it.
- [x] **Orientation lock on Android (R10).** Follow phone, Portrait or Landscape, in the Layout sheet and Settings > Pages. Per device. Android 16 and later ignore an app's orientation on tablets (screens 600 dp and wider), so there the choice does nothing (assumed from Android's rules, not tried).
- Checked in the browser at phone and PC width, light and dark: the theme switches in an open book, e-ink on and off keeps it, and the place holds over five turns of the screen in pages and in scroll.
- [x] **Text size up to 300%.** The user, 2026-12-24: "upgrade font size max from 200% to 300%". The size is per device and no released version syncs it, so an older version cannot send 200% back.
  - Checked in the browser at 300%, phone width and a wide window with two columns, in Pages and Scroll: no word leaves its column.
  - [ ] Known limit: a table wider than the screen is cut off. This happened at 200% too, and larger text makes it more common.
- [x] Checked on the Android 17 emulator, 2026-12-25, without a Google account: the theme follows the system both ways with a book open, e-ink on and off keeps it, each lock choice holds and lets go when the book closes, the place holds over real turns of the phone, and 300% reads well in Pages and Scroll.

## Requested 2026-12-24: a lost library must not delete groups

"Yes, fix it", to "Fix the bug that can delete your groups on every device?".

- [x] Released in 0.5.8. The library database has a random id, and the page keeps a copy beside its sync notes. When they differ, what the database lacks is not sent as deleted. This covers groups, their books, tags and renamed titles.
  - Verified 2026-12-24: page tests (`lostLibrary.test.ts`, four failed first), with two devices on a fake Drive. The same tests pass with 0.5.7's own sync code as the second device.
  - [x] The Rust part (`a_library_keeps_its_id_and_another_has_its_own`) passes. An update from 0.5.7's code on the emulator kept 5 books, 2 groups, a tag and a renamed title; the id was added without an error and stayed the same after a restart.
  - Limit: an older copy of the database put back by hand has the same id, so it is not noticed and newer groups still count as deleted. This includes the `readmax.db.vN.bak` copies made from this version on.
  - Limit: the first sync after the update has no id to compare, so a library lost just before it is not noticed.
- [ ] Not fixed, found on the way: if the page's storage is lost and the database stays, deletes made while a device was on Get only count as normal deletes. The Drive copy then goes to Drive's trash (checked with `planBookSync`, 2026-12-24).

## Requested 2026-12-23: mark a book To read or Finished (feature gaps, L1)

- [x] Set or clear the mark in More info, and for several selected books from the ... menu. The hold menu keeps its four buttons. Rules in DECISIONS, 2026-12-23. Schema version 14.
  - Tests first: status and sections, the tile, More info, the selection, and two devices through a fake Drive (newest wins, an older Readmax in between, Send only, Get only, the three sign-in choices).
  - Checked in the browser with a mocked library at phone and PC width.
- [x] Rust tests and Windows clippy pass, 2026-12-25. A schema 13 library made by a test keeps its books, files, groups, tags, titles, places and library id in schema 14, and no book gets a mark. A lost library file clears no marks on other devices either (`lostLibrary.test.ts`).
- [x] Clippy for Android passes, 2026-12-25. On the emulator, with debug APKs and no Google account:
  - An update from 0.5.8 (schema 13 to 14) kept 7 books, 2 groups, tags, a changed title, a reading place and the library id. No book got a mark, and `readmax.db.v13.bak` was made.
  - With real taps: two books marked at once, Finished from More info, and Section by Status. Opening a To read book cleared its mark and kept its place. A Finished book stayed Finished after a page turn and a restart.
- [x] Released in 0.5.9.
- [ ] Found, not changed: a book read only on another device shows as Not started here, because "never opened" is kept per device and does not sync.

## Requested 2026-12-24: Google search in a sheet

The user: "also instead of openin google browser, can we keep it like the way you can do inside google? bottom thing rises up with small google".

Released in 0.5.13.

- [x] **Search opens Google in a sheet over the book.** [Design note](superpowers/specs/2026-12-24-search-sheet-design.md), approved 2026-12-24: a tap on the book closes the sheet. Page side built and tested (`src/reader/google`), checked in the browser at phone and PC width in a real book with a fake native side (2026-12-26): placement, Esc, a tap on the book, arrow keys afterwards, and Ctrl+F going from Google to search in this book. The button now reads Search Google.
  - [x] Android 17 emulator, Chrome 145, no Google account (2026-12-26): half height, full height, a drag down, Back, X and a tap on the book each work, and the place in the book is the same after closing. On its side Google comes from the right, also after a turn while it is open.
  - Found there: Android 16 and later drop a tap beside another app's window unless the app below asks for it (`setAllowPassThroughOnTouchOutside`). The selection must also be off the screen before Google opens, or its handles take the tap.
  - [x] Android 14 emulator, Chrome 113: the same, upright. That Chrome drops the request the sheet is closed by, so the tap returns to Readmax's screen instead.
  - [x] Windows test build (2026-12-26): Esc with the keyboard in Google and in Readmax, a click on the book, the drag, Back, Close, resizing, and arrow keys turning pages afterwards. Open in browser gave no error; the browser itself was not looked at. Google's page is refused app commands. The Internet tab, which now shares `child_view.rs`, still opens and resizes.
  - Known limit: while Google is up, Android pauses the book. After a turn of the phone it is laid out again only when Google closes.
  - Known limit: on its side, Chrome 113 shows a nearly full-width tab, and a tap on the strip beside it did not close it. X and Back do.
  - Not checked: a tablet, a real phone, and a default browser other than Chrome.
- [x] Installed on this PC on 2026-12-26: the library and the sign-in entry are unchanged. The installed app was not opened.
- [x] The privacy page says where the results open on each platform. The user approved the text on 2026-12-26.

## Requested 2026-12-27: books with a paragraph for every line

The user, with two phone screenshots: "Can we fix this? at different size this happens".

- [x] Lines that a converted PDF stored as paragraphs flow together again, at any text size (`src/reader/engine/brokenLines.ts`). Why it is done this way: [DECISIONS.md](DECISIONS.md), 2026-12-27. Released in 0.5.16, and installed on this PC on 2026-12-28: the library was the same before and after.
  - Checked in the browser with the user's book at 70, 100 and 300% text, 412 and 1280 px wide, pages and scrolled, and in the Android app at 100, 140 and 300%. The other 12 EPUBs in the folder have no chapter it touches. Search, search marks, bookmark text and time left are the same as before. A selection keeps the space between joined lines.
- [ ] Leftovers, not asked for: one paragraph with a `<br>` after every line, and lines stored as `<div>`, still wrap badly. A quoted or centred passage in such a book also keeps its lines.

## Requested 2026-12-24: more options while reading

The user: "The PC view is so limited, we need alot more options I think for PC and Mobile both while reading right? plan this". Approved the same day ("Approve both"), in the order A to F: [the design](superpowers/specs/2026-12-24-reading-options-design.md).

- [x] **A. Every option inside the book, one or two columns, dark PDF pages.** The sheets and Settings share the same controls (`src/reader/ui/MoreControls.tsx`). Columns and dark pages stay on each device.
  - Checked in the browser (web build) at 390 and 1440 px with an EPUB, two PDFs (one with a photo and a coloured diagram) and a CBZ, light, sepia, dark and black. The reading place holds when the columns change. The Settings pages were drawn on their own, not in the app.
  - Checked again 2026-12-26 with bookmarks and search inside a book (0.5.11), at 1440 px and 390 px. Search marks show in both columns and on dark PDF pages. The ribbon stays with its page when the columns change.
  - [x] Checked on the emulator 2026-12-26 (debug build, no Google account): volume keys, orientation and "Keep the screen on" show and work. Auto, One and Two columns work with the phone on its side. Dark PDF pages turn as fast as white ones (12-page PDF, about 1,360 frames per run: 12 to 30 frames over 50 ms with the switch on, 14 to 22 with it off). An update over 0.5.13 kept every row of the library. The Windows app was checked too, signed out.
  - Released in 0.5.14, and installed on this PC on 2026-12-26: every table of the library was the same before and after.
- [x] Android: a book opened right after the start waited for the update check when the network did not answer. Both used the plugin's one worker thread. Internet calls now have their own (`LibraryPlugin.kt`). Measured on the emulator with a dead proxy: 38 s in 0.5.13, 0.05 s now. No automatic test: the plugin has no Kotlin test for this. Released in 0.5.14.
  - Known limit: photos in a dark PDF look like negatives. Keeping them as they are would need a change in how PDF pages are drawn, and a scan, which is one big picture, must still turn dark.
- [ ] Found on the way, not from this work: a PDF can log `Cannot read properties of null (reading 'documentElement')` from `render` in foliate's `pdf.js`. It comes when the view leaves the page before `close()` has run: foliate's size observer then redraws a page that has no document any more. Verified 2026-12-26 on main without this work, by taking the view off the page by hand. Closing a book in the usual way did not cause it in seven tries. No harm seen. A likely fix is a patch that skips the redraw when `contentDocument` is null.
- [ ] `sync.test.ts`, "opens at once after a fresh pull", can time out at 5 s when the PC is busy. It stopped one pre-push run on 2026-12-26 and passed in the next. The whole file takes 5 to 8 s on its own; the likely cause is the first `import("./sync")` inside the test (assumed, not measured).
- [ ] Leftovers of A: the switch in the settings rows moves with the CSS `translate` property, which needs WebView 104. On 103 the colour changes but the knob stays (assumed from the CSS, not run). Scanned PDFs with dark pages are not tried.
- B to F are approved with every recommended choice and not started. Each is one session, in this order, and none changes the database. The design has the files, the layout sketches and what to watch for. In short:
  - [ ] **B. PC layout**, from 1000 px wide: one panel at the right that stays open beside the page, the buttons in the top bar, a thin slider below. Opening the panel lays the text out again: the place must hold, and that must not be saved as a page turn (`useSavedPlace.ts`).
  - [ ] **C. Keys, mouse wheel and full screen on PC.** One page per wheel notch, F11, Ctrl with + and -, a key list on `?`, Alt+Left to go back after a jump. Full screen needs the permission `core:window:allow-set-fullscreen`.
  - [ ] **D. PDF and comic zoom, one page or two.** foliate needs a patch first: at 250% the left part of the page could not be scrolled to (tried 2026-12-24).
  - [ ] **E. Settings for one book only, right to left comics.** Kept on this device, by book hash in `localStorage`.
  - [ ] **F. Brightness on the phone**: a slider in Theme, and a slide up the left edge, off at first. Check on a real phone.

## Requested 2026-12-24: the full Readmax in a browser

- [x] **Tried by hand before 0.5.18 was tagged**, 2026-12-30, in a Windows debug build with made-up books: all of it works, Cancel in both dialogs too (the library code moved to `src-tauri/core/`; all other checks against 0.5.17 passed on 2026-12-29):
  - Windows: add a folder and add single books through the real folder and file dialogs.
  - Settings, Library problems: "Keep one copy", past its confirmation.
  - Known change: a cover over 20 MB for a book that no longer exists is still refused, but the error now names the missing book, not the size.

"also setup readmax to be identical to software and app for browser". [Design](superpowers/specs/2026-12-24-web-full-design.md), with choices in DECISIONS, 2026-12-24. The user approved it with all six recommendations on 2026-12-24 ("Approve all"). The safety fix is live. The design is up to date with 0.5.16 and favourites, and step 2 has [a plan](superpowers/plans/2026-12-28-web-library.md). **Next: step 3.**

- [x] What the main address opens: a home page with an Open Readmax button. Readmax stays at `/app/`, and `/help/` is a guide. Decided by the user on 2026-12-28 ("okay let's do it for all right"). It replaced "Open Readmax" (the app at `/`, information at `/about/`) of earlier that day.
- [ ] From the user: correct the old `vaibhavshiroorkar.github.io` addresses in Google Cloud, if they are still there. They redirect now (checked 2026-12-28), and Google's rules refuse a home page that redirects. Nothing is known to be broken. The chat `readmax-site`, which makes the home page and the guide, has the steps.

- [x] Step 0: a book's scripts no longer run in the web version. Live since 2026-12-25 (4a9381d).
  - Verified on the live page in Chromium, 2026-12-25: a scripted EPUB and MOBI ran nothing, their links clicked too. An EPUB, a PDF and a comic opened. Tests: `webCsp.test.ts`, and the web build fails without the policy.
  - Not tested: a scripted AZW3, Firefox, Safari, a phone.
  - Seen once: "Cannot destructure property 'style'" from foliate's paginator on a first open. It did not come back in 14 more opens, with or without the policy. Cause unknown.
- [x] Step 1: trial of the Rust library code in a browser, in a scratch crate that is thrown away. It answers: does it build here and in GitHub's runner, how large is it, how fast with 10,000 books, does the library survive a restart. The limits for a "no" are in DECISIONS.
  - Yes, 2026-12-29, here and on GitHub's runner. Chrome and Edge pass every limit. Firefox loses nothing but lists 10,000 books in about 0.16 s, over twice Windows' time: accepted. Numbers: DECISIONS, 2026-12-29. The trial's branch and code are deleted.
  - Approved: Rust's browser target, and a C compiler if needed. The Android NDK's clang can build for it, so none should be. It compiles Rust, so no other build should run beside it (jobs side by side crashed on 2026-12-24 with 3.4 GB of memory free).
- [x] Step 2: the library in the browser, without an account. Released in 0.5.19. The Rust store moves to `src-tauri/core/`. The releases it waited for (0.5.9, 0.5.10) are out. No other session should change `store/`, `books/` or `library/` meanwhile.
  - Built 2026-12-30. Seen by hand in the built-in browser with made-up books: add, covers, read an EPUB and a PDF, Back, reload, rename, custom cover, heart, tag, new group, remove, second tab, phone width, and the change-over from today's live version (both books, the place and the bookmark). `scripted.epub` still ran nothing.
  - The user looked at pictures at phone and PC width on 2026-12-30: "Looks good".
  - Checked in Chrome, Edge and Firefox on this PC, 2026-12-30: 10,000 made-up books are the same after a restart, an 80 MB book comes back whole, six kills while saving lose nothing reported as saved, a second tab takes over, and an old database upgrades. Adding 10,000 books in Firefox took about 8 minutes.
  - Builds on GitHub's Linux runner too (Pages run 52765899780, 2026-12-30, on a test branch that is deleted; nothing was published).
  - The shared Rust against the build before it, 2026-12-30: 185 Windows and 181 Android answers equal, APK 0.37% larger, a scan of 1,000 books 0.9% slower, a list of 10,003 books 1.2% slower. Both apps tried by hand. The Windows file and folder dialogs were not opened: their Rust code is the same as in 0.5.18.
  - The user approved the new words on the privacy page on 2026-12-31 ("Use those words"). They went live together with 0.5.19.
  - Live since 2026-12-31. Tried on the live page in the built-in browser with a made-up FB2: added, still there after a reload, read, and reopened at its place (17%). The three site texts, `latest.json` and `android.json` are right. 0.5.19 is installed on this PC, every table of the library the same before and after. Readmax was closed, so 0.5.19 had not opened the library yet.
  - Known, small, left for later: a crash within milliseconds of adding a book can leave it listed without its file (adding it again repairs it). A stop while a book's details are read leaves it without its title or cover. About says "only in this browser" also in a window that keeps nothing.
  - Not tested: Safari, an iPhone, a real Android phone.
  - Later: My files in the browser (task 8 of the plan).
  - Publish the web with each release from here on, not on each push to main (`pages.yml`), so unreleased code never touches a real library.
- [ ] Step 3: install as a web app, and offline. Nothing from the user.
- [ ] Step 4: sign in, and read the library from Drive. Places go both ways, books only come in. First check that a web client sees the apps' Drive files, and that GitHub's certificate still renews behind Cloudflare's proxy.
  - From the user, with exact steps written for them then: a "Web application" client in the same Google Cloud project, a free Cloudflare Worker on `readmax.shiroorkar.com/auth/*`, the client secret typed in by the user only, a test Google account, and an OK for new privacy text. Approving the design did not cover changing those accounts.
- [ ] Step 5: full sync, with adding and deleting from the web. From the user: an OK after using step 4 for a while.
- [ ] Step 6: the rest, each alone: word meanings, own fonts, Add a folder, catalogs and website links. Nothing more from the user: two-step catalog downloads are approved.
- Until then, new features should keep to three rules so the web can take them: see "One code base" in the design.

## Requested 2026-12-27: a clearer Settings, Sync now only with sync off

- [x] One look for Settings and Account: filled cards, filled buttons, red for removing, and rows that open inside their card. Look approved by the user from before and after pictures.
- [x] Sync now is gone while sync is on. With sync off it runs one round (`oneRound.ts`), and sync stays off. With sync on, an error clears by itself: 30 s after a fake Drive came back.
  - If sync was turned off before 0.5.15, the round leaves books out: Readmax had not noted whether they were on. Turning sync on once fixes it.
  - A book deleted while sync is off is deleted in Drive by the next round, as when sync is turned on again.
- Checked 2026-12-27 in a Windows test build and on Android 14 with WebView 113, both signed out: every Settings page, and the Theme sheet in a book. The signed-in Account page was checked only in a browser with a fake Drive.
- Released in 0.5.15, and installed on this PC on 2026-12-28: the library was the same before and after, except for the time of the last folder scan.

## Requested 2026-12-26: favourites, tier lists, public profiles

The user: "Should we plan public profiles for Readmax where users can display their favs and tier list in community mode?" Agreed the same day: favourites, tier lists and sharing without a server first, public profiles later.

- [ ] **Favourites, tier lists, and sharing them as a picture or a link.** Approved by the user on 2026-12-27, decisions 1 to 8 as recommended: [the design](superpowers/specs/2026-12-26-favourites-and-tier-lists-design.md). Releases 1, 2a and 2b are out, the others are not started. In short, one session each:
  - [x] 1. Favourites, synced. Schema version 16. Released in 0.5.17, and installed on this PC on 2026-12-29: the library was the same before and after, except for the new empty column and the time of the last folder scan. `readmax.db.v15.bak` was kept.
    - Verified 2026-12-28 by tests: two devices with the fake Drive, an older version in between, a lost library database, another account, and the schema step comparing every row.
    - Verified 2026-12-28 in debug builds without a Google account: on Windows and on the emulator, the heart, the menu for a mixed selection, the row, the page and a restart. An update over 0.5.16 on the emulator kept every row and made `readmax.db.v15.bak`.
    - Not checked: hearts between two real devices through the real Drive.
  - [x] 2a. Tier lists: several lists, tap to rank, synced. Schema version 17. Released in 0.5.20.
    - The user approved the pictures and the privacy sentence on 2026-12-31 ("Yes").
    - Verified 2026-12-31 by tests: two devices with the fake Drive ranking at once, an older version in between, a lost library database, the account join choices, and the schema step comparing every row.
    - Verified 2026-12-31 by hand, without a Google account: a Windows debug build, the Android emulator and the browser build. An update over an older build kept every row in the browser and on the emulator, and made `readmax.db.v16.bak`. That build said 0.5.18, but had the library code of 0.5.19.
    - Live since 2026-12-31, and installed on this PC: the library was the same before and after, except for the two new empty tables and one book. That book got a Finished mark and a heart by sync, both set on 2026-12-30. `readmax.db.v16.bak` was kept. The live files, the privacy text, the guide and a list made on the live page are right.
    - The release run needed a second try: a restart of the Claude app ended the runner during the Android job. The Windows job then ran, and `gh run rerun <id> --failed` did Android and the publish.
    - Not checked: tier lists between two real devices through the real Drive.
    - Known limit, from the design: a list deleted on one device and renamed later, offline, on another comes back without its books.
  - [x] 2b. Dragging between rows, row names and colours. Released in 0.5.21.
    - The user approved the pictures on 2027-01-01 ("Yes, release it").
    - Live since 2027-01-02, and installed on this PC: every table of the library was the same before and after. The live files, the guide, and a drag and a renamed row on the live page are right.
    - The library's drag is shared now: `dragSession.ts` has the moving cover, the edge scroll and the pointer events. `useBookDrag.ts` and `useTierDrag.ts` hold the rules of each page. `drag.ts` did not change.
    - Verified 2027-01-01: the library's own drag gives the same result before and after the split, 18 gestures with a mouse on Windows and 20 with a finger on the Android emulator.
    - Verified 2027-01-01 by hand-like input (real mouse and touch events) in a Windows debug build, on the emulator and in a browser at phone and PC width: drops in every place, Escape, a cancelled touch, a swipe, a hold, the scroll, and a row's name and colour kept after a reload.
    - Verified by tests: two devices that change rows of one list at once agree on the newest change, and a book ranked meanwhile stays ranked.
    - Known limit: all rows of a list sync as one entry, so the older of two row changes made at once is lost.
    - Escape does not stop a drag in the library, only in tier lists. That is how the library was before.
    - Not checked: a real phone, and two real devices through the real Drive.
    - What it leaves for 3: a row's name can have 20 characters, and a name longer than 3 makes the name column wider (`tier-board-wide` in `tiers.css`). The picture needs room for that too. Adding and removing rows is not built.
  - [ ] 3. Share a picture.
  - [ ] 4. Share a link, and the page on readmax.shiroorkar.com that shows it.
  - Still open (decision 9): the user approves the privacy text of releases 2a, 3 and 4 before each release. The design has the wording.
- [ ] **Public profiles, later.** Not designed and not approved.
  - What it would be: off by default. A name you choose, never your email. Only the books you pick. No comments or messages at first.
  - What it would need:
    - A server that holds users' data, which today's rules exclude, and free-tier limits to check first.
    - Accounts: sign-in for profiles, and a way to stop someone posing as another person.
    - Moderation: a report button, someone who answers reports, and rules for names and list titles.
    - Deletion: remove a profile at once, and answer deletion requests.
    - A changed privacy promise. The page now says the developer receives no reading data. Also a minimum age.
  - What would show it is worth doing: people other than the user share lists by link, and several ask, unprompted, for a page that stays up to date or for a way to find other readers. Readmax has no analytics, so this shows only in GitHub issues, messages and public posts.
  - Until then, a new link for each changed list does most of the job.

## Requested 2026-12-28: a home page and a help guide

- [x] The website: a home page at `/`, the guide at `/help/`, both in `site/`. The user approved it on 2026-12-28; published after 0.5.17. The pictures show public domain books from Standard Ebooks in a throwaway library.
  - Tried in the Windows app: adding books, groups, marks, text looks, search in a book, Define, Library problems, the message for a locked Kindle file.
  - Written from the code and docs, not tried: sign-in, sync, a new phone or account, every Android step, the installer warnings.
- [x] The user, 2026-12-29: rename Help to Documentation on the site, with smoother navigation there. The address stays `/help/`. CSS only: smooth scrolling, a fade between pages, the current section marked in the contents (wide screens), and an "On this page" link that floats on narrow ones. Built and checked at 320, 360 and 1280 px, light and dark. The user approved the pictures. Published together with 0.5.18 and checked at the live address on 2026-12-30: the wording, 320 to 1280 px, and the fade 8 of 8 times.
  - Known limit: the last short sections cannot scroll to the top, so clicking "Readmax in the browser" marks "Report a problem".
- [ ] The user, 2026-12-30: the documentation's topics sat too close to tell apart, and nothing should move or fade between pages. Topics are now in four named groups with a thick line, thin lines between topics, and the same groups in the contents. The page fade, the bold marker and the menu's colour change are gone. Checked at 320 to 1280 px, light and dark. The user approved the pictures on 2026-12-31. Pushed after release 0.5.20, so its own Pages run puts it live.
- [x] Settings > About links to the documentation and the website. Released in 0.5.18. Tried on 2026-12-30 in a Windows debug build and on the Android emulator: both open the right page, and Back returns to About. 0.5.18 was installed on this PC on 2026-12-30: every table of the library was the same before and after. Readmax was closed, so 0.5.18 had not opened the library yet at that point.
- [x] When the full web version is live, change the one sentence about `/app/` on the home page, and "browser" in the guide. Done with 0.5.19. Both change again when sign-in and sync are live (an HTML comment marks the sentence in `site/index.html`).
- [x] The user moved Google's Branding page to the new addresses on 2026-12-29. Google showed "Your branding has been verified and is being shown to users". The user reported the last two steps done: the old domain removed, and a sign-in on Windows and on the phone. Steps: README, "Google sign-in setup", step 3.

Found while writing the guide, not built:

- [ ] An EPUB locked with DRM opens as scrambled signs with no message. A locked Kindle file does get one.
- [ ] Line drawings with a clear background vanish in the dark themes (seen in a Standard Ebooks book).
- [ ] A cover stored as SVG is cached at 100 by 150 pixels and looks blurry in the grid.
- [ ] Android developer verification: from 2027 Google plans to block apps from unregistered developers everywhere, unless the user turns on a setting ([Google's page](https://developer.android.com/developer-verification)). Whether Readmax's developer is registered is unknown.
