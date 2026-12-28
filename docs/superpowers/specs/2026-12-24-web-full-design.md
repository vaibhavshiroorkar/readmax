# The full Readmax in a browser

Status: approved by the user 2026-12-24, all six recommendations ("Approve
all"). Step 0 is live. The trial (step 1) is written but not compiled, on the
branch `claude/web-trial-scratch`. Step 2 has
[a plan](../plans/2026-12-28-web-library.md). On 2026-12-28 the
user decided that the main address opens Readmax
([The front page](#the-front-page)). Progress is in
[PENDING.md](../../PENDING.md).

Written against 0.5.7 and updated on 2026-12-28 for 0.5.16, and for favourites
(planned for 0.5.17, read on its branch). Measurements and claims marked V date
from 2026-12-24 unless a line says otherwise.

The user: "also setup readmax to be identical to software and app for
browser". This is option B of
[the first web note](2026-12-13-readmax-web-design.md). It replaces today's
reader at https://readmax.shiroorkar.com/app/. It also takes the main
address, https://readmax.shiroorkar.com/, once the library works there.

**In short:** it can be done, free, from the same code. The same library,
reader, groups, places, settings and Drive sync run in a browser tab or as an
installed web app. Five things cannot match: watching folders, sync while
closed, sites inside the Internet tab, sharing over Wi-Fi, and volume keys.

Claims are marked **V** (verified on 2026-12-24, sources at the end),
**A** (assumed, with what would check it) or **F** (checked, false).

## Your decisions

| #   | Question                                               | My recommendation                                                                                                                                                  |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Fix a safety hole in today's web reader now?           | **Yes, before anything else.** A script hidden in a book runs on the live page. The apps block it. The fix is small (step 0)                                       |
| 2   | Reuse the apps' Rust library code in the browser?      | **Yes.** It keeps one code base. A short trial comes first and can still say no (step 1)                                                                           |
| 3   | How should sign-in last?                               | **A small free sign-in helper on your Cloudflare account**, so you stay signed in as in the apps. Without it, you click a Google window about once an hour         |
| 4   | Which books does a browser download?                   | **A book downloads when you open it.** The rest show in the library with a cloud mark. A switch, "Keep all books here", gets everything                            |
| 5   | How do catalog books arrive, where the site blocks us? | **Two steps:** your browser downloads the file, then you add it. The other way is a relay on Cloudflare that carries the book file, close to your "no server" rule |
| 6   | How careful should the first sync be?                  | **Books only come in at first.** Reading places go both ways. Adding and deleting from the web come one step later                                                 |

The user approved all six on 2026-12-24.

## What a browser cannot match

| In the apps                                  | In a browser                                                                                                                     | What the web version does                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Watch folders, rescan                        | Only Chrome and Edge let a page keep a folder; none can watch it while closed (V)                                                | "Add a folder" **copies** the books in. Chrome and Edge remember the folder for "Check for new books". Firefox and Safari pick it again |
| Sync while closed                            | Chrome has a background event, but a page needs a token and a visit; Firefox and Safari have none (V)                            | Syncs while open, and once more as it closes. Account says "Syncs while Readmax is open"                                                |
| Sites inside the Internet tab                | Many sites refuse to be shown in another page, and a page cannot see their downloads (A: web security rules, not tested by site) | The Websites list stays. Each opens in a new tab. "Then add the file here"                                                              |
| Catalog downloads                            | Gutenberg and Internet Archive lists load. Gutenberg's book file, and the one Archive book that answered, are blocked (V)        | Browse and search as now. Download opens the file in a new tab, then Add books. A catalog that allows it downloads directly             |
| Your own catalog servers                     | Work only if the server allows other sites, and only over HTTPS (A: try one Calibre server)                                      | Say which of the two failed, and name the apps                                                                                          |
| Share my library                             | A page cannot run a server, and the phone's pairing check needs its own network code (A)                                         | Hidden. Drive sync does this job                                                                                                        |
| Volume keys turn pages                       | Phone browsers keep them (A: try on a phone)                                                                                     | Setting hidden. Taps, swipes and keyboard work                                                                                          |
| Orientation lock (0.5.8)                     | Chrome on Android and Firefox; not Safari (V). Chrome also needs full screen (A)                                                 | Shown where it works                                                                                                                    |
| Hide the phone's bars                        | Full screen, after a tap                                                                                                         | A full screen button                                                                                                                    |
| Tray, close to tray, in-app updater          | No meaning in a browser                                                                                                          | Hidden. The page updates itself                                                                                                         |
| Open a book file with Readmax                | Installed web app on Chrome and Edge for PC only. Share to Readmax: Chrome on Android (V)                                        | Offered there, hidden elsewhere                                                                                                         |
| Books are ordinary files in a folder you see | A browser keeps them in its own hidden storage                                                                                   | My files shows one place, "This browser", with folders. "Save a copy" gets a file out                                                   |

**Same as the apps:** the reader and all its settings, library, groups, tags,
places, drag, covers, search, word meanings, own fonts, library problems,
Drive sync, devices, and account switching. Private windows cannot keep a
library (A), so they open single books only.

**Browsers.** Chrome and Edge get everything above. Firefox and Safari get
everything except remembered folders, opening files and sharing in.

## How it works

```
 the same screens (React)
        |  invoke("library_books"), as today
        +-- Windows, Android: Tauri -> thin wrapper ----+
        |                                              +-> readmax-core (Rust)
        +-- browser: src/web -> background worker -----+    store, book ids,
                                 (core as WebAssembly)      covers, series
```

### 1. The library store

What matters, in order: one code base; the user's data safe; works in all
four browsers on free static hosting; speed with 10,000 books; effort.

| Option                                                                        | One code base                                                                                | Works on our hosting             | Risk and effort                                                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------- |
| Simplest: grow today's `backend.ts` (localStorage plus IndexedDB)             | No. Every library feature written twice                                                      | Yes (V: it runs today)           | localStorage holds a few MB, so a large library does not fit                                      |
| IndexedDB, rewritten in TypeScript                                            | No. About 3,300 lines of store code, tests included, twice, and again for each schema change | Yes (V)                          | Low risk now, a second set of bugs for ever                                                       |
| Official SQLite WebAssembly, our SQL called from TypeScript                   | Half. The schema is shared, the logic is not                                                 | Yes, with its `sahpool` mode (V) | Medium                                                                                            |
| **The Rust store as WebAssembly**, same database, files in the browser's disk | **Yes.** Every schema change (15 today, 16 with favourites) arrives with a rebuild           | Yes, same mode (V: docs)         | Medium to large: the core must be split from Tauri first. Not built yet (A), so the trial decides |

**Pick: the Rust store as WebAssembly.** Runner-up: official SQLite
WebAssembly.

- The `rusqlite` version Readmax already uses (0.44.0) builds for the browser
  and brings SQLite with it (V: its README, and `sqlite-wasm-rs` is in our
  `Cargo.lock`).
- `store/` has no Tauri in it (V: grep). The commands around it do, so they
  split into a plain function in the core and a one-line wrapper.
- Book files and covers live beside the database in the browser's private
  disk space (OPFS). All four browsers have it (V).
- **What would change it:** the trial cannot build on this PC and in GitHub's
  runner, adds over 4 MB to the download, or lists 10,000 books at under half
  the speed of Windows. Then the runner-up.

**Found while writing the trial (2026-12-28).** From reading code, not from a
build:

- No LLVM install should be needed. The Android NDK on this PC has clang 21,
  and it lists `wasm32` as a target (V). `wasm-bindgen` can be a normal
  dependency instead of an installed tool (A: the trial builds it).
- This storage mode has no WAL. The store asks for WAL and should get SQLite's
  older journal instead (A: the trial).
- `backup_before_upgrade` asks `Path::exists`, which always says no in a
  browser. With an old backup there, the store would not open (A: the trial).
  Step 2 gives the store another way to ask.
- The metadata readers take a path. A browser has none, so step 2 lets them
  read from any source of bytes.
- WebAssembly runs in our worker under the live page's security rules, in
  Chrome (V: dry run with a stand-in core).

**One tab at a time.** This storage mode allows one open tab (V). A second tab
says "Readmax is open in another tab" with "Use it here". That also stops two
tabs from syncing as one device.

**Space.** Chrome, Edge and Safari allow about 60% of the disk. Firefox allows
10% of the disk, at most 10 GB, until the user agrees to more (V). When it is
full, books stay in Drive and the library says so.

### 2. Sign-in

What matters, in order: you stay signed in, as in the apps; a script can never
read the long-lived key; free; no server that stores books; effort.

| Option                                                            | Stays signed in                                                  | Long-lived key                                  | Server                                              |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Google's browser button (token model)                             | No. A click for each new token, about hourly (V: Google's guide) | None                                            | None                                                |
| Our own redirect to Google                                        | Partly, at each start                                            | None                                            | None. Google strongly discourages building this (V) |
| The desktop client's secret in the page                           | Yes                                                              | In the page, readable by any script             | None. Google says never to publish a web secret (V) |
| Firebase sign-in                                                  | Yes for Firebase, but not for Drive (A)                          | At Google                                       | Google's                                            |
| **A small Cloudflare Worker** that swaps Google's code for tokens | **Yes**                                                          | In an encrypted cookie that scripts cannot read | One, stores nothing                                 |

**Pick: the Worker.** Runner-up: Google's button, which needs no server at
all. Swapping between them changes one function, so "no server of any kind" is
a fine answer to decision 3.

- It answers only `readmax.shiroorkar.com/auth/...`: sign in, get a new
  one-hour token, sign out. It never sees a book, a title or a reading place,
  and keeps no database and no log of tokens.
- The page holds the one-hour token in memory only, then talks to Drive
  itself, as in the apps.
- Your domain is already on Cloudflare (V: its name servers).
- **Prior art:** ttu Ebook Reader syncs a browser library through Google
  Drive. Without a client secret its sign-in lasts 50 minutes, then asks again
  (V: its README). That is the runner-up in real life. Readest has a web app too, with its own cloud (A: our 2026-12-15 research). Neither shares a library with Readmax.

**Does the web see the same Drive files?** Google limits `drive.file` and the
hidden folder to "the app". Windows and Android already use two different
clients in one Google project and see each other's books (V: our check of
2026-12-16). A web client in the same project should as well (A). Step 4
checks this first, with a test account. If it fails, sync stops there and I
come back to you.

### 3. Sync

The sync code is TypeScript in the page, and it runs unchanged. Three pieces
in Rust or Kotlin need a browser version: upload, download and the account
calls. Drive accepts both part downloads and resumable uploads from our
address (V: preflight requests). Whether a cut-off upload resumes is assumed.

- **Same book, same id.** Today's web reader names books by SHA-256. The apps
  use a partial MD5, so nothing would match. The web moves to the apps' id and
  carries its five kept books and their places over.
- **Books in Drive only** show as tiles with a cloud mark. This is the "cloud
  tiles" item already pending for the apps, so they gain it too. Covers come
  from reading only the needed parts of an EPUB in Drive (A: tested in step 4).
- **Older apps ignore an unknown device type** (V: `parseDeviceFile` and
  `parseSettingsFile` refuse it). So the web calls itself a PC or a phone, and
  adds a field, `web: true`. New versions show "Chrome on Windows"; old ones
  show "your PC".
- **Android checks.** The page decides "Android" from the browser's name, in
  34 files (V: 0.5.16, tests left out). In Chrome on a phone it would call Android code that is not
  there. One place must answer three ways: Windows, Android, web.

## Keeping your books safe

A browser can clear everything: when the disk is full, or in Safari after
seven days of use without a visit (V). An installed app or a granted
"keep my data" request lowers the risk.

**Cleared storage is never a delete.** I ran the real sync code with an empty
library:

- **Books: safe today (V).** No deletes, nothing trashed, the books are
  offered again. Only a "Remove" by the user makes a delete.
- **Groups: safe since 0.5.8 if the database is lost (V).** Before, a lost
  database with surviving sync notes made every group look deleted. Now the
  database has a random id (`Store::library_id`), the page keeps a copy, and
  a difference means nothing is sent as deleted. Bookmarks do the same.
- **Not covered:** an older copy of the database put back has the same id. And
  if the page's notes are lost while the database stays, deletes made on "Get
  only" count as normal deletes. See PENDING, "a lost library must not delete
  groups".

So the web follows these rules, each with a test:

1. **One stamp in both places.** This extends the library id above. The
   database and the page's notes hold the same random id. If they differ or
   one is missing, all sync notes are dropped before any sync, and the browser
   joins as a **new device**. Joining
   deletes nothing (DECISIONS, 2026-12-22). Its old files in Drive stay, so
   earlier deletes still count. The old name shows under Older devices.
2. **"Remove download" is not "Remove book".** The first frees space here. The
   second asks, and deletes everywhere.
3. **Free space only after Drive has it.** Drive must hold a copy with the
   same checksum first. The browser goes on listing that book: a copy that no
   device lists is offered to nobody (V).
4. **A brake.** If one sync would delete more than 10 books or groups that the
   user did not just remove, it stops and asks.
5. **Books only come in at first** (decision 6), using the "Get only" rule the
   sync code already has. Until step 5 the web hides Remove, and says that a
   book added there stays there.
6. Without sync, Account says "These books are only in this browser".

**Versions living together.**

- Drive files stay `version: 1`, and changes only add fields. A higher number
  in one book list stops book sync on every older app (V: `readLists`).
- The web updates **with each release**, not on each push to `main` as today
  (V: `pages.yml`). Otherwise unreleased code would touch real libraries.
- A tab left open on an old version is told to reload before it syncs. An old
  version refuses a newer database (V: `migrate_to`).

## One code base

- **A new library feature** is a function in `readmax-core`, plus one line in
  the Tauri wrapper and one in the web's list. Read marks, bookmarks and later
  highlights then reach the web with the next release.
- **A new screen** reaches the web by itself: the web opens the same `App.tsx`.
  `WebApp.tsx` goes away.
- **One list of abilities** (`src/platform/`) replaces scattered checks:
  watch folders, share, volume keys, updater. Screens ask it what to show.
- **A test that catches gaps.** `src/web/commands.ts` lists every command as
  _core_, _page_ or _hidden, because..._. The test reads the command names from
  `lib.rs` and the page. It fails, before a push, when one has no answer. A
  second test opens the library, reader and settings as the web version, and
  fails if anything calls a hidden command.

**Other work.** The library redesign is on hold, so the web takes the library
as it is. Read marks (0.5.9), bookmarks (0.5.10) and search in a book (0.5.11)
are released, so step 2 no longer waits for them. Step 2 moves files in
`src-tauri/src/store`, `books` and `library`, so no other session should change
those at the same time.

What 0.5.13 to 0.5.17 mean for the web:

| Release | Change                                                           | In the web version                                                                                |
| ------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 0.5.13  | Google results in a sheet inside the reader (Windows)            | A new tab, as today. `hasGoogleSheet` already says no                                             |
| 0.5.14  | More reading options in the book, columns, dark PDF pages        | Same: page code                                                                                   |
| 0.5.15  | New look for Settings; "Sync now" only with sync off             | Same: page code. Sync itself waits for step 4                                                     |
| 0.5.16  | Books that store every line as a paragraph                       | Same: page code                                                                                   |
| 0.5.17  | Favourites: schema 16, `set_favourite`, a heart, a side menu row | Same: a column in the store and one more command. **Step 2 starts only when 0.5.17 is on `main`** |

Tier lists wait until after step 2. Their shared links will use
`readmax.shiroorkar.com/list/`, so the web app must leave that address alone.

**Until the web is built, new features should keep to three rules:** store code
without Tauri types; Drive files at `version: 1` with only added fields; and no
new bare `isAndroid` check where "not Windows" is meant.

## Installed as an app

- Own window and icon, and it works offline with the books already here: a web
  manifest and a service worker that keeps the page itself.
- Chrome, Edge, Android and Safari can install it. Firefox on a PC may not (A).
- A new version downloads in the background and starts at the next opening, or
  at once from a "Reload" message. Never in the middle of a book.

## The front page

**Decided by the user on 2026-12-28: option A.** Asked "Should
readmax.shiroorkar.com open Readmax itself once your library works there?", they
answered "Open Readmax". It switches only when the library works in the browser
and they have seen pictures of it. The Google steps are theirs to do, and are
written out in [the plan](../plans/2026-12-28-web-library.md), task 10.

Before that they had written that the main address "is still not readamx". Today
it is an information page, and the reader is at `/app/`.

**What Google asks of the home page** on the sign-in screen (V: Google's
[rules](https://support.google.com/cloud/answer/13807376) and
[branding help](https://support.google.com/cloud/answer/13464321), read
2026-12-28): it describes the app and says why it asks for user data. Anyone can
see it without signing in. It links to the privacy page, at the address given on
the sign-in screen. It is on a domain the owner has verified. It does not
redirect elsewhere. Google does not say whether the app itself may be that page.

**A problem today.** Our README records the home page given to Google as
`vaibhavshiroorkar.github.io/readmax/`. That address now redirects to
readmax.shiroorkar.com (V: it answers 301), which the rules do not allow.
Sign-in is not known to be affected. I cannot see what Google Cloud holds now, so
the first step is that you look (A). Step 4 needs the new domain there anyway.

| Option                                                       | A visitor gets                     | Google                                                                            | Risk                                                           |
| ------------------------------------------------------------ | ---------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **A. The app at `/`, the information at `/about/`**          | Readmax at once                    | You change the home page to `/about/` once. Usually minutes, at worst 2 to 3 days | Low: the old details stay in force until the new ones pass (V) |
| B. The app at `/`, with the information inside it            | Readmax at once                    | Home page is `/`                                                                  | A reviewer may see an app, not a description. Google is silent |
| C. The information at `/`, and people with books are sent on | The app only from the second visit | Home page is `/`                                                                  | The home page then redirects, which the rules refuse           |
| D. As today, with a bigger "Open Readmax" button             | One more click, each time          | Home page is `/`                                                                  | None, but it is not what you asked for                         |

**Chosen: A.** Runner-up: B, which needs no change of home page to `/about/`.

- **Books kept today survive the move.** Browser storage belongs to the site,
  not to the page's path, so `/app/` and `/` share it (A: a web standard; step 2
  tests it).
- **Old links keep working.** `/app/` stays for good as a small page that sends
  people to `/`. `/privacy.html` does not move. `/auth/` and `/list/` stay free
  for sign-in and tier lists.
- **A newcomer is not lost.** An empty library says in two lines what Readmax is,
  with links to the Windows and Android apps, `/about/` and the privacy page.
- **Order:** you see the pictures. `/about/` is published, and `/` stays as it is.
  You change the addresses in Google, and they are accepted. Only then does `/`
  open Readmax. Undoing it is one release.
- **Before step 3.** An installed web app is tied to its address, so
  moving it later would leave people with an old copy.

## Steps

Sizes are by files touched: S under 10, M 10 to 30, L more. Each step but the
trial ends in something you can use.

| Step                              | You get                                                                                                       | Size | Main files                                                                                                   | From you                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| **0. Close the hole**             | Books can no longer run scripts on the live page. Shipped alone                                               | S    | `vite.config.ts`, a test with `scripted.epub`                                                                | Decision 1                                                                    |
| **1. Trial** (thrown away)        | A yes or no on the Rust store: builds, size, speed with 10,000 books, reopening after a restart               | S    | A scratch crate outside the app                                                                              | Given 2026-12-28: Rust's browser target, and a C compiler only if needed      |
| **2. Your library in a browser**  | The real library screen: many books, groups, places, tags, covers, search, My files, settings. No account yet | L    | New `src-tauri/core/`, wrappers in `books/`, `library/`, `sync.rs`; `src/web/`, `src/platform/`, `pages.yml` | A look at the result, then the Google steps                                   |
| **3. Install and offline**        | Own window, offline reading, open files (PC) and share in (phone)                                             | S    | `src/web/`, a manifest, a service worker                                                                     | Nothing                                                                       |
| **4. Sign in, read your library** | Your Drive library and reading places on any computer. Places go both ways, books only come in                | L    | New `auth-worker/`, `src/account/`, `src/web/drive*.ts`, `src/sync/`, cloud tiles in `src/library/ui/`       | Google and Cloudflare settings below, a test Google account, new privacy text |
| **5. Full sync**                  | Add, delete, groups and settings from the web too. One more device like the others                            | M    | `src/sync/books/`, `src/settings/`                                                                           | Your OK after using step 4 for a while                                        |
| **6. The rest**, each ships alone | Word meanings (5 MB, on first use), own fonts, Add a folder, catalogs and website links                       | M    | `src/web/`, `dictionary/`, `fonts/`, `src/catalog/`, `src/internet/`                                         | Decision 5                                                                    |

Until steps 5 and 6 land, the web hides what is missing and never shows a
button that fails. Bookmarks come with the library. Highlights and backup join
when the apps have them.

**Your settings for step 4** (about ten minutes, I give exact clicks then):

1. In the **same** Google Cloud project: a new "Web application" client, with
   our address and `/auth/callback`. No new permissions, so no Google review
   (V: both are on Google's non-sensitive list).
2. In Cloudflare: a free Worker on `readmax.shiroorkar.com/auth/*`. This turns
   on Cloudflare's proxy for that name; whether GitHub's certificate still
   renews behind it must be checked first (A).
3. You enter the client secret yourself. It never goes into the repo or chat.

## Free limits

| Used                   | Free limit                                                                           | Enough for                                               | When it runs out                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| GitHub Pages           | 100 GB a month (soft), 1 GB site (V)                                                 | About 10,000 first visits at 10 MB each (A)              | GitHub may slow the site. Move the page to Cloudflare, where static files are free and unlimited (V) |
| Cloudflare Worker      | 100,000 requests a day (V)                                                           | About 10,000 devices a day at 10 requests each (A)       | New tokens fail until midnight UTC. Reading goes on, sync waits. No bill                             |
| Google Drive API       | 1,000,000 units a minute for the project, 325,000 per user (V), shared with the apps | About 3,000 devices open at once (DECISIONS, 2026-12-19) | Drive refuses for a moment and sync tries again. A 1 TB a day cap is announced, not in force (V)     |
| The user's Drive space | 15 GB, shared with Gmail                                                             | As in the apps                                           | As in the apps: uploads stop while 1 GB is left                                                      |

## Security

- **The hole (V).** I opened the repo's own `scripted.epub` on the live page.
  Its script ran and reached the page around the book. Today it could read the
  books and places kept in that browser. With sign-in it could reach the
  user's Drive files, so step 0 comes before all else.
- **The fix works (V).** With the apps' content rules added to the live page,
  the same script was refused and the book still opened. PDFs and comics must
  be tested in step 0.
- **Live since 2026-12-25 (V).** On the live page a scripted EPUB and MOBI ran
  nothing, and an EPUB, a PDF and a comic opened.
- The Worker checks that each request comes from our page, and accepts only
  our callback address.
- `docs/SECURITY.md` and the privacy page get the web version, the cookie and
  the Worker before step 4 ships.

## Appendix: every command

The page uses 98 of the 101 Rust commands, plus 9 Android ones (V: script over
`lib.rs` and `src`, 0.5.7). **Same** means the same result through the core or
the page. 0.5.16 has 112 Rust commands, and favourites add `set_favourite` (V:
the list in `lib.rs`, 2026-12-28). All 113 are in the table; the newer ones were
sorted by reading them, not tried.

| Area             | Commands                                                                                                                                                                                                          | In a browser                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Reading          | `read_book`, `recent_books`, `get_position`, `save_position`, `set_book_meta`, `note_open`                                                                                                                        | Same                                                                          |
| Marks            | `set_read_mark`, `set_favourite`, `book_marks`, `save_marks`, `sync_marks_state`, `sync_forget_deleted_marks`                                                                                                     | Same                                                                          |
| Library          | `library_books`, `library_files`, `book_files`, `delete_book`, `set_book_title`, `set_series`, `set_tags`                                                                                                         | Same                                                                          |
| Groups           | `list_shelves`, `create_shelf`, `rename_group`, `order_groups`, `delete_group`, `change_shelves`, `set_on_shelf`                                                                                                  | Same                                                                          |
| Covers           | `covers_dir`, `covers_to_render`, `save_cover`, `reset_custom_cover`, `mark_no_cover`                                                                                                                             | Same; images come from browser storage instead of a file address              |
| Problems         | `library_problems`, `retry_failed_file`, `dismiss_failure`, `locate_book`, `keep_one_copy`                                                                                                                        | Same; `locate_book` asks for the file again                                   |
| Rules            | `get_rules`, `set_rules`, `default_rules`                                                                                                                                                                         | Same; they apply when adding a folder                                         |
| Adding books     | `pick_books`                                                                                                                                                                                                      | Same, with the browser's file picker                                          |
| Folders          | `library_folders`, `pick_library_folder`, `add_picked_folder`, `cancel_picked_folder`, `preview_folder`, `rescan_folder`, `remove_folder`                                                                         | Different: copies in; remembered in Chrome and Edge only                      |
| Main folder      | `main_folder`, `set_main_folder`, `adopt_main_folder`, `ensure_main_folder`                                                                                                                                       | Different: always "This browser"; no choice shown                             |
| My files         | `files_locations`, `files_list`, `files_new_folder`, `files_rename`, `files_move`, `files_delete`, `files_add`, `files_drop_target`                                                                               | Different: works on the browser's storage; a delete has no Recycle Bin        |
| Opened from away | `open_incoming`, `keep_incoming`                                                                                                                                                                                  | Different: installed app on Chrome and Edge for PC; share on Android          |
| Book sync        | `book_sync_library`, `book_sync_upload`, `book_sync_download`, `book_sync_delete`, `book_sync_device`                                                                                                             | Same; bytes move through the page's worker. No Wi-Fi check outside Chrome (A) |
| Background sync  | `book_sync_queue`                                                                                                                                                                                                 | Not possible: uploads run while open                                          |
| Other sync       | `sync_own_positions`, `sync_apply_positions`, `sync_library_state`, `sync_apply_library`, `device_info`                                                                                                           | Same; the device name is the browser's                                        |
| Account          | `account_sign_in`, `account_cancel_sign_in`, `account_access_token`, `account_sign_out`, `account_switch_begin`, `account_switch_commit`, `account_switch_cancel`, `account_signed_in`, `open_google_permissions` | Same, through the Worker                                                      |
| Fonts            | `pick_font`, `list_fonts`, `read_font`, `remove_font`                                                                                                                                                             | Same                                                                          |
| Words            | `define_word`                                                                                                                                                                                                     | Same after a 5 MB download on first use                                       |
| Search           | `search_web`                                                                                                                                                                                                      | Different: a new tab, as today                                                |
| Catalogs         | `catalog_fetch`                                                                                                                                                                                                   | Different: only sites that allow it; Gutenberg and Internet Archive do (V)    |
|                  | `catalog_download`                                                                                                                                                                                                | Different: mostly two steps                                                   |
|                  | `catalog_allow_writes`                                                                                                                                                                                            | Not needed                                                                    |
| Internet tab     | `internet_in_browser`                                                                                                                                                                                             | Same: a new tab                                                               |
|                  | `internet_open`, `internet_bounds`, `internet_visible`, `internet_back`, `internet_reload`, `internet_close`, `internet_download`                                                                                 | Not possible, hidden                                                          |
| Google sheet     | `google_open`, `google_bounds`, `google_visible`, `google_back`, `google_in_browser`, `google_close`                                                                                                              | Not possible, hidden: `search_web` opens a new tab                            |
| Share            | `share_status`, `share_pair`, `share_set`, `share_new_code`, `share_forget_devices`                                                                                                                               | Not possible, hidden                                                          |
| App settings     | `get_app_settings`, `set_app_settings`                                                                                                                                                                            | Not needed: close to tray is hidden                                           |
| Test only        | `debug_pick_folder`, `debug_open_path`                                                                                                                                                                            | Not needed                                                                    |
| Android only     | `google_authorize`, `google_choose_account`, `google_clear_token`                                                                                                                                                 | Replaced by the Worker                                                        |
|                  | `pick_folder`, `list_tree`                                                                                                                                                                                        | Replaced by the browser's folder picker                                       |
|                  | `set_bars`, `set_reader_mode`                                                                                                                                                                                     | Different: full screen and keep awake work; volume keys do not                |
|                  | `check_apk_update`, `install_apk`                                                                                                                                                                                 | Not needed                                                                    |

### Browser support (V, MDN's data)

| Ability                     | Chrome, Edge (PC) | Chrome on Android | Firefox | Safari             |
| --------------------------- | ----------------- | ----------------- | ------- | ------------------ |
| Private disk space (OPFS)   | 102               | 109               | 111     | 15.2               |
| "Keep my data" request      | 55                | 55                | 57      | 15.2               |
| Pick and remember a folder  | 86                | 132               | No      | No                 |
| Watch a folder while open   | 133               | No                | No      | No                 |
| Background sync event       | 49                | 49                | No      | No                 |
| Open files with the web app | 102               | No                | No      | No                 |
| Appear in the phone's Share | n/a               | 76                | No      | No                 |
| Keep the screen on          | 84                | 84                | 126     | 16.4 (iPhone 18.4) |
| Lock orientation            | Partly            | 38                | 144     | No                 |

## How the claims were checked

- **Code:** read and searched at 0.5.7 (911ff92). The empty-library cases ran
  `registers.ts`, `organization.ts` and `plan.ts` from `src/sync` in Node, in
  a scratch copy.
- **Live page:** `scripted.epub` in Chromium 156, once as it is and once with
  the content rules added by hand. The test book was removed after.
- **Drive and catalogs:** `curl` with our address as the origin. No sign-in,
  no Drive data. Two other Internet Archive book links answered 503, so "blocked"
  there rests on one book.
- **2026-12-28:** Google's pages were read, and the live addresses asked with
  `curl`. The trial's page, worker and kills ran in Chrome with a stand-in for
  the Rust core.
- **Not done:** no build of the Rust core for a browser, no web sign-in, no
  phone or Safari test.

Sources: Google on
[choosing a sign-in model](https://developers.google.com/identity/oauth2/web/guides/choose-authorization-model),
[browser apps](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow),
[web servers](https://developers.google.com/identity/protocols/oauth2/web-server),
[Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) and
[Drive limits](https://developers.google.com/workspace/drive/api/guides/limits);
[SQLite in browsers](https://sqlite.org/wasm/doc/trunk/persistence.md);
[rusqlite](https://github.com/rusqlite/rusqlite) and
[sqlite-wasm-rs](https://github.com/Spxg/sqlite-wasm-rs);
[storage limits (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria);
[browser support data (MDN)](https://github.com/mdn/browser-compat-data);
Cloudflare [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) and
[static files](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/);
[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits);
[ttu Ebook Reader](https://github.com/ttu-ttu/ebook-reader).

The choices are in [DECISIONS.md](../../DECISIONS.md) (2026-12-24) and the steps
in [PENDING.md](../../PENDING.md).
