# Competitors

What other readers do, what users and reviewers say about them, and what Readmax takes from each.

This is a living doc. When a feature ships, update its row in the "In Readmax now" column, in the same commit. Research first done 2026-12-10.

How sure each claim is:

- **Verified:** the source was read during research. Where only a search snippet was seen, it says "snippet".
- **Assumed:** background knowledge, not checked. It says what would check it.
- **Unknown:** not checked, no basis to guess.

## Readmax today (v0.4.0)

| Platform | Works now? | What you get                                                                                                                                                                                                                                     | Still missing               |
| -------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| Windows  | Yes        | A library of the folders you choose: exclude rules with an import preview, series, shelves, tags, duplicates, covers, folder watching. Opens EPUB, PDF and CBZ with themes, fonts, spacing, tap zones, keys, contents and a remembered position. | Sync (M5), annotations (M6) |
| Android  | No         | The app builds and runs on the emulator, but reading on Android is not tested yet.                                                                                                                                                               | M4 (v0.5.0)                 |

## Who is popular (checked 2026-12-11)

Install bands come from Google Play; tracker estimates (AppBrain, AppCurves) disagree with each other by snapshot date, so read them as rough.

| App                 | Google Play band | Tracker estimate              | Rating                             | Label                                                                                                                                                                   |
| ------------------- | ---------------- | ----------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Amazon Kindle       | 100M+            | about 490M lifetime           | 4.8 from about 4.9M                | Verified, [Play](https://play.google.com/store/apps/details?id=com.amazon.kindle&hl=en_US), [AppCurves](https://appcurves.com/app/amazon-kindle)                        |
| ReadEra             | 50M+             | about 57M                     | 4.86 from about 1.4M               | Verified, [AppBrain](https://www.appbrain.com/app/readera-book-reader-pdf-epub/org.readera)                                                                             |
| Moon+ Reader (free) | 10M+             | about 29M                     | 3.5 to 3.7 from about 230K to 270K | Verified, [Play](https://play.google.com/store/apps/details?id=com.flyersoft.moonreader&hl=en&gl=US), [AppBrain](https://www.appbrain.com/app/com.flyersoft.moonreader) |
| Moon+ Reader Pro    | 1M+              |                               | 4.2 from about 107K                | Verified, [IndieTower](https://indietower.com/apps/android/com.flyersoft.moonreaderp)                                                                                   |
| Kobo Books          |                  | about 30M across Kobo's apps  | 4.1 to 4.46, sources conflict      | Verified, [AppBrain](https://www.appbrain.com/dev/Kobo+Books/)                                                                                                          |
| Librera             |                  | 5M+ across its apps           | 4.2                                | Verified, [AppBrain](https://www.appbrain.com/dev/Librera/)                                                                                                             |
| Readest             |                  | about 26K to 27K GitHub stars |                                    | Verified stars, [GitHub](https://github.com/readest/readest); downloads unknown                                                                                         |

**The Android app to beat for your own files is ReadEra, not Moon+.** ReadEra has about 5 times the installs and a far better rating. Its biggest gap is sync: it has backup and restore, not live sync across devices, and no PC app (assumed: no listing mentions one). Moon+ users are lukewarm, and their main complaint is sync that needs manual setup and fails, more than the UI.

**Readmax's target:** the best reader for books you own, on Android and Windows, with sync that works. Sync (M5) matters more than any single reader feature.

## What Readmax takes from each app

| App            | Best ideas Readmax takes                                                                                                                                                    | Milestone   | In Readmax now                                                 | What Readmax will still lack compared with it                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Moon+ Reader   | Deep reading settings (themes, fonts, spacing, margins), tap zones, volume-key paging, reading statistics                                                                   | M2, M4, 1.x | Partly: themes, fonts, spacing, margins, tap zones             | Auto-scroll, many extra formats (MOBI, FB2, DjVu, CHM, DOCX), TTS in v1, shelf widgets, OPDS before 1.x            |
| ReadEra        | One-time pricing for all devices, series and collections in the library, duplicate detection, a central list of quotes and notes                                            | M3, M6, 1.x | Partly: series, shelves, duplicate detection                   | DjVu, DOC/DOCX, RTF and ODT support                                                                                |
| Lithium        | Clean, modern UI with no clutter                                                                                                                                            | M2          | Partly: plain reading UI                                       | Nothing material (Lithium reads only EPUB)                                                                         |
| Librera        | Free Google Drive sync of progress, bookmarks and tags                                                                                                                      | M5          | No                                                             | Wide format list (DjVu, FB2, RTF, MOBI, AZW), a free F-Droid build                                                 |
| Readest        | Same engines (foliate-js, PDF.js); content-hash book matching; shelves, bulk tags, multi-key sort; highlight export; e-ink full refresh every N turns; per-ABI Android APKs | M2 to M6    | Partly: same engines, content hash, shelves, tags              | iOS, macOS, Linux and web; translation; AI; audiobooks and read-along; web-novel import; Parallel Read; OPDS; DjVu |
| KOReader       | E-ink first design (no animations, true night theme, partial refresh), partial-MD5 book identity, KOSync progress sync (later)                                              | M3, M4, 1.x | Partly: partial-MD5 book id                                    | PDF reflow (post-1.0 spike), 200+ gestures, plugins, runs on Kindle, Kobo and PocketBook devices, DjVu             |
| Kindle         | Position and highlight sync across devices                                                                                                                                  | M5, M6      | No                                                             | A bookstore, X-Ray, Kindle Unlimited, DRM books                                                                    |
| Play Books     | Upload once, read on any device                                                                                                                                             | M5          | No                                                             | Cloud copies of book files (Readmax v1 syncs data, not files), a store                                             |
| PocketBook     | Free cloud sync of library, positions and settings                                                                                                                          | M5          | No                                                             | iOS app, PocketBook e-ink device support                                                                           |
| Mihon          | Comic modes: RTL, LTR, vertical, long strip; crop borders; smart fit; tap-zone presets; e-ink flash on page change                                                          | 1.x         | No                                                             | Online sources and extensions, tracker sync (AniList and similar)                                                  |
| Kavita, Komga  | ComicInfo.xml metadata, series from folders, glob exclude rules, spreads with a cover-offset toggle (Komga style)                                                           | M3, 1.x     | Partly: ComicInfo.xml, series from folders, glob exclude rules | A web server for several users                                                                                     |
| Calibre        | Series from Calibre tags, a metadata source chain (Open Library, Google Books)                                                                                              | M3, 1.x     | Partly: series from Calibre tags                               | Format conversion, a full library manager                                                                          |
| Boox NeoReader | Fast PDF crop                                                                                                                                                               | 1.x         | No                                                             | Handwritten notes, Boox account sync                                                                               |
| Foliate        | foliate-js itself, which Readmax uses as its engine                                                                                                                         | M2          | Yes                                                            | Linux desktop app                                                                                                  |
| Thorium        | Accessibility focus (screen readers, keyboard navigation)                                                                                                                   | 1.x         | No                                                             | LCP DRM, macOS and Linux                                                                                           |

## Feature matrix

Status of each app comes from the sections below. "Paid" means the feature needs a paid tier.

| Feature                          | Moon+                        | ReadEra       | Librera      | Readest                      | KOReader            | Readmax plan                | In Readmax now             |
| -------------------------------- | ---------------------------- | ------------- | ------------ | ---------------------------- | ------------------- | --------------------------- | -------------------------- |
| Android                          | Yes                          | Yes           | Yes          | Yes                          | Yes                 | M4                          | No                         |
| Windows                          | No                           | No            | No           | Yes                          | No (desktop: Linux) | M2                          | Yes                        |
| EPUB                             | Yes                          | Yes           | Yes          | Yes                          | Yes                 | M2                          | Yes (Windows)              |
| PDF                              | Yes                          | Yes           | Yes          | Yes                          | Yes, with reflow    | M2                          | Yes (Windows)              |
| CBZ                              | Yes                          | Unknown       | Yes          | Yes                          | Yes                 | M2                          | Yes (Windows)              |
| CBR                              | Yes                          | Unknown       | Yes          | No                           | Yes (since 2025.08) | 1.x                         | No                         |
| Android to Windows sync          | No                           | No            | No           | Yes (500 MB, 3 devices free) | No                  | M5, free                    | No                         |
| Sync through your own cloud      | Paid (Dropbox, WebDAV)       | Paid (Drive)  | Free (Drive) | Paid ($4.99/mo and up)       | Progress only       | M5, free                    | No                         |
| Book matching for sync           | Filename                     | Filename/path | Filename     | Content hash                 | Content hash        | Content hash (M3)           | Content hash (no sync yet) |
| Scan only folders you choose     | Unknown                      | Yes (assumed) | Unknown      | Yes                          | File browser        | M3                          | Yes, on Windows            |
| Exclude rules and import preview | No (assumed)                 | No (assumed)  | No (assumed) | Hidden folders only          | No                  | M3                          | Yes                        |
| Series grouping                  | Paid, metadata only          | Paid          | Unknown      | Grouping and field search    | Via plugin          | M3, fallback chain          | Yes, fallback chain        |
| Shelves and tags                 | Yes                          | Collections   | Tags         | Yes                          | Collections         | M3                          | Yes                        |
| Duplicate detection              | No (users report duplicates) | Yes           | Unknown      | Unknown                      | No                  | M3                          | Yes, by content hash       |
| Highlights and notes             | Yes                          | Yes           | Yes          | Yes                          | Yes                 | M6                          | No                         |
| E-ink mode                       | Unknown                      | Unknown       | Unknown      | Yes (since Sep 2026)         | Best in class       | M4                          | No                         |
| TTS                              | Paid extras                  | Unknown       | Yes          | Yes                          | Yes                 | 1.x                         | No                         |
| Ads in free version              | Yes                          | No (assumed)  | Yes          | No                           | No                  | Never                       | n/a                        |
| Open source                      | No                           | No            | Yes          | Yes (AGPL)                   | Yes (AGPL)          | License decided pre-release | n/a                        |

## Top 10 pains (mined 2026-12-14)

**Sample.** Google Play, US store, English, phone filter, "Most relevant" order: about 100 one-star, 80 two-star and 100 three-star ReadEra reviews; about 100, 80 and 80 for Moon+; 23 reviews at 1 to 3 stars out of the first 120 for Readest (1.7K ratings, 4.5). Reviews run from 2018 to December 2026. The script read more than it printed: roughly 60 to 70 one-star, 30 to 50 two-star and 30 to 40 three-star per big app were read. Plus MobileRead, GitHub and search results. Reddit threads did not come up in search, so Reddit is **unknown**.

**How sure.** Each pain is verified as said by users (read on the store page). The order is a judgement, not a count, so treat the rank as **assumed**. "Readmax" is checked against 0.4.19 code and docs.

| #   | Pain                                                                                                       | Who                                                                                | Examples seen                                                                                                                                                                   | Readmax                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | Ads that interrupt reading: full screen, video, sound, a cookie wall                                       | Moon+ free                                                                         | Many 1 to 3 star reviews, with up to 120 "helpful" votes                                                                                                                        | **Fixed**: no ads                                                                                       |
| 2   | Wants all files on the phone, scans them unasked, lists non-books                                          | ReadEra, Moon+                                                                     | "scans every folder on your phone" (Dec 2026); Moon+ all-files demand                                                                                                           | **Fixed**: only the folders you pick, with exclude rules and a preview                                  |
| 3   | Copies, moves or deletes your files; storage fills with duplicates                                         | ReadEra (copies to Download, deletes from Trash), Readest (duplicates the library) | Several in each                                                                                                                                                                 | **Fixed**: books are read where they are; no code deletes a book file (searched `src-tauri` 2026-12-14) |
| 4   | Lost notes, highlights, bookmarks, position or whole library after an update or a new phone                | All three                                                                          | "lost all of my notes"; restore from an old file wiped Moon+ books                                                                                                              | **Partly**: books keyed by content hash, database backed up before upgrades. No export or restore yet   |
| 5   | No sync, or sync that needs setup, costs money or goes backward                                            | All three                                                                          | ReadEra "no cross platform"; Moon+ Dropbox broke; Readest issues [5859](https://github.com/readest/readest/issues/5859), [6881](https://github.com/readest/readest/issues/6881) | **Not yet** (M5)                                                                                        |
| 6   | PDF reading: cannot enlarge or reflow text, margins, crashes on big files                                  | All three                                                                          | The most repeated ReadEra 3-star theme                                                                                                                                          | **Not fixed**: two fit modes only, no reflow or crop                                                    |
| 7   | Read-aloud: locked behind payment in the background, bad voice, stops                                      | All three                                                                          | Very common in ReadEra and Readest                                                                                                                                              | **Not built** (after 1.0)                                                                               |
| 8   | Controls hard to find, bars vanish or will not show, accidental page turns                                 | ReadEra, Moon+                                                                     | "bars disappearing" for a year in one review                                                                                                                                    | **Partly**: plain UI, tap zones; one bars bug of ours was fixed before 0.5.0                            |
| 9   | Highlight colours, custom fonts and other basics behind Premium                                            | ReadEra, Moon+                                                                     | Colours and TTS named most                                                                                                                                                      | **Fixed for fonts** (free); highlights are M6                                                           |
| 10  | Book will not open, freezes, or renders wrongly (RTL, symbols, maths, SVG), slow import of large libraries | All three                                                                          | Readest import slows badly at 2,815 books ([3714](https://github.com/readest/readest/issues/3714))                                                                              | **Unknown**: not tested against hard books. See the 10,000-book result in DECISIONS.md                  |

Next three worth fixing, after sync: restore and export (4), PDF zoom and crop (6), highlights with free colours (M6).

## ReadEra deep-dive (2026-12-14)

- **Price:** $14.99 once in the US store, 4.8 from 67.9K ratings, 100K+ installs, 30-day refund stated on the page. Verified, [Play](https://play.google.com/store/apps/details?id=org.readera.premium&hl=en&gl=US). The free app shows 4.9 from 1.62M, 50M+.
- **Premium:** Google Drive sync (books, progress, bookmarks, quotes), background read-aloud, one page of all quotes and notes, one dictionary word list, own fonts, library view modes, extra quote colours, page thumbnails. Verified, same page and [readera.org/premium](https://readera.org/premium).
- **What reviews praise** (positive reviews read on the free app): no ads, works offline, no account, free, many formats, remembers the page, simple clean UI, finds books by itself, collections and series, highlights and dictionary. Verified as review claims.
- **Auto-detection:** with "All files access" it scans the whole device; without it, it lists only books handed to it. It can be limited to Downloads or chosen folders, with exclusions. Verified by use (hands-on below). Reviews from 2020 to 2026 object to the permission.
- **Backup and restore:** Settings has a local backup and restore that leaves out the book files (verified, hands-on). A third-party tool reads it as a `.bak` file holding `library.json` (assumed from [readera-cites](https://readera-cites.netlify.app/); not opened here). The December 2026 release note says backup was improved for very large libraries (verified, Play). Restore was not run: **unknown** how it matches files on a new phone.
- **Formats:** EPUB, PDF, DOC, DOCX, RTF, MOBI, AZW3, DJVU, FB2, TXT, ODT, CHM, CBZ, CBR, and Markdown since December 2026. Verified, Play.

### Day one: what Readmax must match

| ReadEra has, free                                 | Readmax 0.4.19                        | Needed?                                           |
| ------------------------------------------------- | ------------------------------------- | ------------------------------------------------- |
| Opens and remembers the page                      | Yes                                   | Done                                              |
| Finds books without setup                         | Folders you pick                      | Keep ours; make the first pick easy               |
| Series, authors, collections, To Read / Have Read | Series, authors, groups, tags, status | Done                                              |
| Highlights, bookmarks, quotes, notes              | No                                    | **Yes**, M6. The largest gap                      |
| Dictionary on long press                          | Yes, offline                          | Done, and better                                  |
| MOBI, AZW3, FB2                                   | No (foliate-js can read them)         | **Yes**, cheap                                    |
| DOC, DOCX, DJVU, CHM, ODT                         | No                                    | No. Say "books, not office files"                 |
| Read aloud (foreground)                           | No                                    | Probably; decide after M6                         |
| Backup and restore of data                        | No                                    | **Yes**: one file, before asking anyone to switch |
| Search inside a book                              | Unknown: not checked                  | Check                                             |

## The apps in detail

### Moon+ Reader (Android only)

- **Features:**
  - 10+ themes, day and night switch, line spacing, font scale, justified text with hyphenation, 5 auto-scroll modes, reading statistics.
  - Offline and online dictionaries, translation.
  - Formats: EPUB, PDF, TXT, HTML, MOBI, AZW/AZW3, FB2, DOCX, DjVu, CHM, CBR/CBZ, Markdown, MHT, OPDS.
  - Verified, [moondownload.com](https://www.moondownload.com/).
- **Sync:** position, bookmarks, highlights and notes through Dropbox or WebDAV, between Android devices only. Pro only. Verified, same source.
  - Every device needs the same cloud account and the same book file. Verified (snippet), [user blog](https://raymondlamsk.blogspot.com/2018/03/moon-reader-how-to-sync-bookmark-bet-devices.html).
  - Google Drive sync reportedly broke after version 10.5. Verified (snippet), [CloudsPress](https://www.cloudspress.com/moon-reader-pro-the-complete-guide/).
- **Pricing:**
  - Pro removes ads and adds TTS extras, Bluetooth key control, password lock, sync and widgets. Verified, [moondownload.com](https://www.moondownload.com/).
  - Pro is a separate app, not an in-app upgrade. Pro v10.3 shipped Dec 2025. Verified, [MobileRead, Jan 2026](https://www.mobileread.com/forums/showthread.php?p=4563430).
- **Ratings:** 3.8 from about 271k reviews (free), 4.3 from about 106k (Pro). Verified (aggregator), [grand-screen](https://grand-screen.com/apps/moon-reader/reviews/). Google Play showed 3.5 to 3.7 and a 10M+ band on 2026-12-11 (see "Who is popular").
- **Users praise:**
  - Many features. Complex, but easier once set up. A cheap one-time purchase that lasts for years. Verified, [MobileRead](https://www.mobileread.com/forums/showthread.php?p=4563430).
  - Scrolling modes most readers lack. Verified (aggregator), [grand-screen](https://grand-screen.com/apps/moon-reader/reviews/).
- **Users complain:**
  - A user could not find how to remove ads. The answer was a separate paid app. Verified, [MobileRead](https://www.mobileread.com/forums/showthread.php?p=4563430).
  - Pro sometimes refused to open books while offline. One user switched apps over it; another could not reproduce it. Verified, disputed, same thread.
  - "Crashes and freezes", "features unintuitive". Verified (low-quality aggregator), [grand-screen](https://grand-screen.com/apps/moon-reader/reviews/).
  - Duplicate files and duplicate books on the shelf. Verified (aggregator), [grand-screen Pro](https://grand-screen.com/apps/moon-reader-pro/reviews/).
  - Sync needs manual Dropbox or WebDAV setup, and Google Drive sync fails for some users. Verified as review claims, [Morph, 2026](https://www.morphbooks.com/is-worth-it/moon-plus-reader).
  - Older versions synced to the furthest page, not the latest. Verified for 2012 to 2015, [MobileRead](https://www.mobileread.com/forums/showthread.php?t=233499); current status unknown.
  - Reviewers call the UI dense and built for power users, but some praise it, so "old-looking UI" is a weaker complaint than unreliable sync. Verified, same source.
  - Library auto-scan that pulls in every PDF, and no Windows sync. These are the Readmax founder's own complaints. No public source checked them. Unknown.

#### Hands-on: Moon+ Reader 10.8 (free), 2026-12-12

Installed from Google Play on the Android 17 emulator (x86_64, 1080x2400). All verified by use, with screenshots and UI dumps, unless marked. Emulator timings use the host PC's GPU, so they rank apps against each other and do not predict a phone.

- **Permissions:** the library needs "All files access" (read, change and delete every file). Without it, the home screen shows only a dialog, and books open one at a time from the Files app. Readmax asks only for the folders you pick.
- **First run:** an overlay teaches the tap zones (Page Up, Options, Page Down), then the book opens full screen.
- **Speed, same book and method for each app** (`am start -W`; 20 swipes with `dumpsys gfxinfo`):

  |                            | Readmax 0.4.8             | Moon+ 10.8                 |
  | -------------------------- | ------------------------- | -------------------------- |
  | Cold start, 3 runs         | 494, 312, 315 ms          | 483, 439, 429 ms           |
  | Open the sample EPUB       | not measured the same way | 469 ms first, 159 ms again |
  | Late frames over 20 swipes | 16% and 13% (2 runs)      | 4%                         |
  | 90th percentile frame      | 28 ms                     | 18 ms                      |

  ReadEra (634, 554, 563 ms) and Lithium (484, 448, 428 ms) cold starts were measured too; both stopped before a book could open (ReadEra's terms screen, Lithium's storage permission).

- **Formats:** the sample EPUB, PDF (opens with its chapter list showing) and CBZ (fit to width, page counter "1/20") all open. In the scripted EPUB nothing visibly changed, so its scripts did not run (assumed from the screenshot).
- **Reader bar:** title on top; a progress slider and five buttons below. The buttons are chosen and ordered by the user from 13 (orientation, day and night, speak, autoscroll, chapters, bookmarks, brightness, font size, search, tilt to turn, visual options, control options, miscellaneous), on one row or two.
- **Footer:** battery, clock, chapter with page in chapter ("Chapter 2 (7/14)"), percent.
- **Visual Options** is a half sheet over the live page with its own search. Font size, color and name; bold, italic, underline, shadow, anti-alias; background color or image, transparency; justify, hyphenation; paragraph, line and letter spacing, font scale; four margins with Reset; save and load as a theme; 8 page-flip animations shown as previews (None by default here).
- **Themes:** 8 presets (Day, Night, Pure white, True black and four paper textures), export and import, "change colors only", AMOLED black, automatic day and night switch.
- **Control Options:** orientation, shake action, actions for left and right taps plus a 9-square tap grid, long tap, every hardware key (volume, back, menu, search, camera, D-pad, custom keycodes), four swipe directions, fling to turn, and taps on the mini status bar.
- **Miscellaneous:** status bar, keep awake, brightness and font size by swiping the screen edges, keep one line when paging, open last book at start, time left, page numbers instead of percent, first-line indent, trim blank lines, print page numbers (EPUB), use the book's fonts, disable book CSS, footnotes inline, reading-time and fixed-time reminders, blue-light filter, dual page, page-turn sound, focus aids (reading ruler, bold first word, bold first letters), recent books in the reader, ignore screen edges, sync (Dropbox, WebDAV, FTP, Google Drive), autoscroll and speed reading, link and note colors, image options, backup and restore.
- **Dictionary:** Moon+ defines nothing itself. Dictionary button: tap opens one choice, long tap another, from ColorDict/BlueDict/GoldenDict, Oxford, WordWeb, TheFreeDictionary, ABBYY Lingvo, a custom online dictionary address, Google Translate, or any app that takes selected text (Android's text actions; on the emulator, Ask Gemini and Read aloud). Optional: open the dictionary straight away on a long tap. The selection menu has 12 actions, each on or off and reorderable: copy, highlight, note, dictionary, speak, share, search, translate, Wikipedia, Google, history, names replacement.
- **App options:** shelf look (wooden background, progress and rating on covers), auto-import from folders, main folder `/sdcard/Books`, cover size, hidden files, Android dynamic colors, AMOLED, follow system dark mode, a Continue Reading button, an E-ink mode, language.

### ReadEra (Android)

- **Pricing:** Premium is a one-time payment for all your devices. Verified, [readera.org/premium](https://readera.org/premium). $14.99 in the US store (see the deep-dive above).
- **Premium features:**
  - Google Drive sync of books, documents, progress, bookmarks and quotes.
  - One list of all quotes, notes and reviews.
  - Extra highlight colors, page thumbnails, custom fonts, library display modes.
  - Verified, [readera.org/premium](https://readera.org/premium).
- **Library:**
  - Groups by authors, series and collections. "About Document" helps find duplicates. Verified (snippet, from a competitor's comparison page), [readest.com](https://readest.com/compare/readest-vs-readera).
  - A user suggested setting its auto-scan to specific folders, which implies you can choose them. Verified (snippet), [MobileRead](https://www.mobileread.com/forums/showthread.php?p=3972178).
- **Reach:** 50M+ installs on Google Play, 4.86 from about 1.4M ratings. Verified, [AppBrain](https://www.appbrain.com/app/readera-book-reader-pdf-epub/org.readera).
- **Users praise:** one reviewer prefers it to all alternatives, Kindle included. Verified (aggregator), [android-stats](https://android-stats.com/d/org.readera.premium/reviews).
- **Users complain:**
  - Some books grouped into the wrong series, with no way to see where the series came from. Verified, [MobileRead, 2023](https://www.mobileread.com/forums/showthread.php?t=352419).
  - The first scan showed "phantom" entries for long-deleted files, which broke sync until removed. Verified (snippet), [LinLog](https://linlog.skepticats.com/entries/2021/10/readera-finally-has-synchronization.php), [MobileRead](https://www.mobileread.com/forums/showthread.php?t=357653).
  - Backup turned on by mistake tried to copy whole libraries to Google Drive. Verified (snippet), same sources.
  - Sync breaks across different accounts or file locations. Verified (snippet), [MobileRead](https://www.mobileread.com/forums/showthread.php?t=357653).
  - Users want more customization. Verified (aggregator), [android-stats](https://android-stats.com/d/org.readera.premium/reviews).
  - No real cross-device sync: reviewers call it the one missing thing. Verified, [App Store reviews](https://apps.apple.com/us/app/readera-book-reader-pdf-epub/id1669188337?see-all=reviews&platform=iphone), [mwm.ai](https://mwm.ai/apps/readera-book-reader-pdf-epub/1669188337).
  - Settings, progress and collections lost after updates; premium called overpriced. Verified as review claims (Play reviews, summarized).
  - No PC app. Assumed: no listing mentions one.

#### Hands-on: ReadEra 26.12.04 (free), 2026-12-12

All verified by use on the Android 17 emulator (x86_64), 2026-12-12, unless marked. No timings: another build was loading the PC's CPU during this pass.

- **Library:** without "All files access" it lists only books handed to it. File scan offers everywhere, Downloads only, or chosen folders, plus exclusions and an auto-start switch.
- **Menus:** the drawer has Books, Favorites, To Read, Have Read, Authors, Series, Collections, Formats, Folders, Downloads and Trash.
- **Settings:** open the last book at start, page-flip animation, volume keys, tap scheme, page indicator, text-to-speech, full screen, brightness by swiping the left edge, day and night by tapping a corner, bookmark by tapping a corner, multi-document windows, screen-on timeout, parental control, backup and restore (books not included).
- **Reader panel:** page flipping (horizontal), colour mode, font, size, weight, line spacing, alignment with hyphenation, two pages in landscape, margins.
- **Fonts:** 10 bundled, chosen per language (Merriweather is the default; Alice, Comfortaa, Noto Serif, Roboto and others). Adding your own fonts needs ReadEra Premium.
- **Long press on a word:** Copy, Quote, Translate, Dictionary, More. With nothing set up, Dictionary opens Google's "define:" search in a Chrome tab over the book. Dictionary and Translator each take any app or a URL template with `{text}`. A looked-up word is saved to ReadEra's own word list and stays underlined in the book.

### Lithium (Android)

- EPUB only: no PDF, MOBI or comics. Verified (aggregator), [AlternativeTo](https://alternativeto.net/software/lithium-epub-reader/about).
- Pro is an unlock key. It adds Google Drive sync of progress, highlights, notes and bookmarks, but not the book files. Verified (third-party listing), [APKPure](https://apkpure.net/lithium-pro/com.faultexception.reader.pro/amp).
- A community "lithiumpatch" project adds features. Verified, [GitHub](https://github.com/Ed9en/lithiumpatch).
- Still updated in 2025. Verified (aggregators, dates inconsistent), [APKMirror](https://www.apkmirror.com/?p=8246592), [SourceForge](https://sourceforge.net/app/lithium-epub-reader/).
- Clean Material UI, no ads. Assumed (check the Play listing).
- Complaint: permission issues on some newer devices. Verified (third-party listing), [APKPure](https://apkpure.net/lithium-pro/com.faultexception.reader.pro/amp).

#### Hands-on: Lithium 0.26 (free), 2026-12-12

All verified by use on the Android 17 emulator (x86_64), 2026-12-12, unless marked. No timings: another build was loading the PC's CPU during this pass.

- **Library:** after the storage permission it scanned the whole device unasked. It pulled in test files from other apps' folders, listed one book twice ("The Long Road") and showed no covers.
- **Settings:** short. Keep screen on, full screen, app theme, backups, sync (off), volume keys, rotation lock, open last book, library folder. Turning pages by tapping the sides is off by default.
- **Reader panel:** flow (auto, paged, scrolled), brightness with auto, four themes and more, text size, alignment, margin, line spacing, font.
- **Long press on a word:** Copy, Share, Search, seven highlight colours and underline in one bar. No dictionary. The overflow lists Android's text actions from other apps (on the emulator: Ask Gemini, Read aloud).

### Librera (Android, open source)

- Formats: PDF, EPUB, MOBI, DjVu, FB2, TXT, RTF, AZW, AZW3, HTML, CBZ, CBR. Verified (aggregator), [AlternativeTo](https://alternativeto.net/software/librera-reader/about).
- Pricing:
  - The free app has ads.
  - PRO costs $5.99 one-time.
  - The F-Droid build is free with no ads.
  - Verified (aggregators), [TechBloat](https://www.techbloat.com/software/librera-reader/), [IzzyOnDroid](https://apt.izzysoft.de/fdroid/index/apk/com.foobnix.pro.pdf.reader?repo=main).
- Free Google Drive sync of progress, bookmarks, recents, favorites and tags. Filenames must match on every device. Verified, [librera.mobi 8.1](https://librera.mobi/what-is-new/8.1/).
- Users praise the range of reading settings: rated 4.6 from 5,709 reviews. Verified (aggregator), [android-stats](https://android-stats.com/d/com.foobnix.pdf.reader/reviews).
- Users complain:
  - Ads are "a little intrusive".
  - TTS could be better.
  - Occasional crashes.
  - Verified (aggregators), [TechBloat](https://www.techbloat.com/software/librera-reader/), [android-stats](https://android-stats.com/d/com.foobnix.pdf.reader/reviews).

### Readest (Windows, Android, macOS, iOS, Linux, web)

Readmax's closest rival: it uses the same stack.

- **Stack:**
  - Tauri 2, Next.js 16, foliate-js, PDF.js, zip.js, fflate.
  - AGPL-3.0, about 27.2k stars.
  - Calls itself a rewrite of Foliate.
  - Windows needs WebView2.
  - Verified, [GitHub](https://github.com/readest/readest).
- **Features:**
  - Formats: EPUB, PDF, MOBI, AZW3, FB2, CBZ, TXT, HTML, Markdown. No CBR.
  - Paged or scrolled reading. Full-text search in a book or a shelf.
  - Highlights, notes and bookmarks.
  - Dictionaries (including Yomitan and RDICT imports), Wikipedia, DeepL and Yandex translation.
  - TTS, audiobooks, and read-along with EPUB media overlays or a local audio file.
  - Parallel Read, reading ruler, speed reading.
  - OPDS and Calibre integration, web clipping, web-novel import.
  - Keyboard and screen-reader support.
  - Planned: AI summaries, reading stats, handwriting.
  - Verified, [GitHub](https://github.com/readest/readest).
- **Pricing:** Verified, [readest.com/pricing](https://readest.com/pricing).

  | Plan               | Price           | Cloud storage | Devices   |
  | ------------------ | --------------- | ------------- | --------- |
  | Free               | $0              | 500 MB        | 3         |
  | Plus               | $4.99/mo        | 5 GB          | Unlimited |
  | Pro                | $9.99/mo        | 20 GB         | Unlimited |
  | Full Customization | $19.99 one-time | n/a           | Unlimited |

  Lifetime storage packs cost $9.99 to $49.99. Syncing through your own WebDAV, Google Drive, OneDrive, iCloud or S3 needs Plus, Pro or Full Customization. The 3-device cap on Free arrived in 0.12.26 (26 Nov 2026). Verified, [releases](https://github.com/readest/readest/releases).

- **Self-hosting:**
  - A Docker stack (Supabase, MinIO, Kong) runs the web client.
  - Migrations are manual.
  - Its docs do not say whether the native apps can use a self-hosted backend. Unknown.
  - Verified, [docker README](https://github.com/readest/readest/blob/main/docker/README.md).
- **KOReader sync:**
  - Option 1: progress only, through a kosync server.
  - Option 2: Readest's own server through a plugin. It syncs progress, notes and files, matched by content hash, but has no backward sync.
  - Verified, [Readest wiki](https://github.com/readest/readest/wiki/Sync-with-Koreader-devices).
- **Library, from release notes in late 2026:**
  - Bookshelves and bulk tags (0.12.10).
  - Folder scanning that skips hidden folders (0.12.12).
  - Page-count sort and natural sort (0.12.16).
  - Multi-key sort, drag to reorder, author and series field search, automatic grouping (0.12.26).
  - Highlight export to Notion, Readwise, Obsidian and others.
  - Verified, [releases](https://github.com/readest/readest/releases).
- **E-ink and Android work:**
  - E-ink mode (0.12.8).
  - Launch freezes fixed (0.12.10).
  - Full refresh every few turns, volume-key paging; the APK shrank from 90 MB to 57 MB (0.12.12).
  - Per-ABI APKs (0.12.16).
  - Pen page turns and a Contrast theme (0.12.26).
  - Verified, [releases](https://github.com/readest/readest/releases).
- **Recent bugs:** Verified, [issues](https://github.com/readest/readest/issues?q=is%3Aissue+e-ink+OR+eink+OR+boox+OR+slow+OR+lag).
  - Long TTS caching got the app killed for low memory (#8395).
  - Covers pop in slowly; startup loaded full-size covers (#8223, #8230).
  - Slow repeat searches in large EPUBs (#8114).
  - BOOX volume keys turned the page and changed the volume (#8091).
- **Most-wanted open issues:** Verified, [issues by reactions](https://github.com/readest/readest/issues?q=is%3Aissue+is%3Aopen+sort%3Areactions-%2B1-desc).
  - SumatraPDF-style features (#996).
  - Android nav bar on center tap (#6795).
  - PDF reflow on mobile (#556).
  - DjVu (#819) and importing annotations (#715).
  - Tagging notes (#1740) and book settings inside the reader (#5296).
  - Page numbers by device layout (#7123).
  - End-to-end encrypted sync (#2795) and a global annotation library (#5080).
  - Tabs (#5984) and PDF margin crop (#4021).
  - Kobo sync (#4411).
- **Users praise:** feature-rich, easy, no ads. Verified, [AlternativeTo](https://alternativeto.net/software/readest/about). One review says sync makes it ideal for reading on several devices. Verified (snippet), [MakeTechEasier](https://maketecheasier.com/readest-ebook-reader/).
- **Users complain:** too little found to say. A MobileRead reply recommended it for non-e-ink devices only. Verified, [MobileRead, Jul 2026](https://www.mobileread.com/forums/showthread.php?p=4599597).

#### Hands-on: Readest 0.12.26 (arm64 build from its GitHub release), 2026-12-12

All verified by use on the Android 17 emulator (x86_64), 2026-12-12, unless marked. No timings: another build was loading the PC's CPU during this pass. The ARM build ran under the emulator's ARM translation and took about 20 seconds to show its first screen; a phone will be faster.

- **First screen:** "Start your library", Import Books, and "Sign in to sync your library".
- **Long press on a word:** highlight styles (highlight, underline, squiggle) and five colours, then copy, highlight, note, search, dictionary, translate, read aloud and tools.
- **Dictionary:** a bottom sheet over the book. It shows the Wiktionary entry (credited CC BY-SA) with linked words, a pronunciation button, Learning and Mastered tags for a word list, and a Wikipedia card. Sources can be reordered and switched: Wiktionary and Wikipedia built in, the system dictionary, Context Dictionary and X-Ray (Premium), and Google, Urban Dictionary, Merriam-Webster and Goodreads (web).
- **Settings, 8 tabs:**
  - Font: override the book's font, size, minimum size, weight, serif (Bitter by default), sans, monospace, and custom fonts.
  - Layout: paragraph and line spacing, word and letter spacing, indent, justification, hyphenation, four margins, columns, header and footer (time left, pages left, progress, clock, battery).
  - Theme: 11 colour themes plus custom, background image, highlight colours, a reading ruler, dialogue highlighting.
  - Behaviour: scroll or page, tap and swipe options, volume keys, custom keys, quick actions, paging animation, e-ink and colour e-ink modes, swipe for brightness, keep awake, gamepad, and "Allow JavaScript" (off by default).
  - Integrations: nearby BookDrop, KOReader sync, Readwise, Hardcover, Notion, Obsidian; cloud sync through Readest Cloud, or Google Drive, WebDAV, S3 and OneDrive (all Premium); OPDS catalogs; Audiobookshelf; email books to your library.
  - Also Language (dictionaries, translation), text-to-speech (voices, word highlighting, audio cache) and custom CSS.

### KOReader (Kindle, Kobo, PocketBook, reMarkable, Android, Linux)

- **Formats:** PDF, DjVu, CBT, CBZ, EPUB, FB2, MOBI, DOC, RTF, HTML, CHM, TXT. CBR since v2025.08. AGPL-3.0, about 31.7k stars. Verified, [GitHub](https://github.com/koreader/koreader), [releases](https://github.com/koreader/koreader/releases).
- **Features:**
  - PDF reflow and margin crop (k2pdfopt), OCR on image-only pages.
  - Partial refresh and night mode.
  - Calibre and OPDS, Wikipedia, StarDict, reading statistics, plugins.
  - Verified, [features list](https://github.com/koreader/koreader/wiki/Features-list).
- **Sync:**
  - kosync syncs progress only, keyed by a partial MD5 of the file. The server stores no file names. Verified, [koreader-sync-server](https://github.com/koreader/koreader-sync-server).
  - It keeps the furthest position. Replacing a book file left a stale hash. Verified (snippet), [MobileRead](https://www.mobileread.com/forums/showthread.php?p=4548705).
  - v2026.07 added a Cloud storage plugin with better WebDAV. Verified, [releases](https://github.com/koreader/koreader/releases).
- **Users praise:**
  - 200+ gesture actions. Verified, [todoereaders](https://en.todoereaders.com/Complete-guide-to-koreader-for-e-readers.html).
  - User patches and CSS tweaks. Verified, [informatecdigital](https://informatecdigital.com/en/Complete-guide-to-Koreader-plugins-and-customization/).
  - A true night theme, per-book hyphenation, and highlights stored next to each book. Verified, [futurion, Aug 2026](https://futurion.blog/koreader-vs-boox-neoreader-sideloaded-libraries-when-the-vendor-app-fights-epub/).
- **Users complain:**
  - Hard to install on some devices, with no formal support. Verified, [AlternativeTo](https://alternativeto.net/software/koreader/about).
  - Only partial CSS support. Verified, [futurion](https://futurion.blog/koreader-vs-boox-neoreader-sideloaded-libraries-when-the-vendor-app-fights-epub/).
  - The official guide itself says to learn the interface first. Verified, [user guide](https://koreader.rocks/user_guide/).

#### Hands-on: KOReader v2026.07.1 (x86 build from its GitHub release), 2026-12-12

Installed on the emulator. It stops at "Please allow the app to manage all files" (All files access). Not tested further: granting that is left to the user.

### Amazon Kindle app

- Amazon removed book downloads from its website in Feb 2025. Old Android app versions lost downloads on May 26, 2025. Verified, [The eBook Reader](https://blog.the-ebook-reader.com/2025/05/05/amazon-closing-android-loophole-that-allows-backing-up-kindle-ebooks/).
- Books got harder to back up in Sep 2025. Verified (headline only), [Android Authority](https://www.androidauthority.com/amazon-kindle-e-books-drm-harder-to-backup-3601341).
- The legacy Kindle for PC app stopped working on June 30, 2026. Amazon replaced it with a new app for Windows 11 only, from the Microsoft Store, so Windows 10 users lost the desktop app. Verified, [BGR, Apr 2026](https://bgr.com/2156691/kindle-for-pc-app-discontinued-replacement/), [The eBook Reader](https://blog.the-ebook-reader.com/2026/06/04/new-kindle-reading-app-for-windows-now-available-to-download/). "Kindle for PC shut down" without the replacement is False.
- "Download & Transfer via USB" ended on Feb 26, 2025. Verified, [Good e-Reader](https://goodereader.com/blog/kindle/amazon-removing-download-and-transfer-on-the-kindle-feb-26th).
- Kindle still cannot open EPUB directly; Send to Kindle converts it on upload. Verified, [TechRadar](https://www.techradar.com/news/amazon-kindle-will-finally-support-epub-books-but-theres-a-catch).
- Kindle e-readers keep almost no reading stats. Verified as a blog claim, [The eBook Reader, May 2025](https://blog.the-ebook-reader.com/2025/05/19/ebook-readers-lack-useful-reading-history-and-reading-stats/). Critics say the home screen puts promotions ahead of your library. Verified as reported, [Android Authority](https://www.androidauthority.com/amazon-kindle-2026-3657863/).
- Users complain about lock-in, lost local copies and always-online fears. Verified, comments on [The eBook Reader](https://blog.the-ebook-reader.com/2025/05/05/amazon-closing-android-loophole-that-allows-backing-up-kindle-ebooks/).
- Whispersync, Send to Kindle and X-Ray. Assumed (check Amazon's help pages).

### Google Play Books

- You can upload EPUB and PDF and read them on any signed-in device. Verified, [Google help](https://support.google.com/googleplay/answer/11012086?hl=en).
- PDF bookmarks, highlights and notes sync only for uploads after Jan 20, 2026. Verified, same source.
- Limits: 100 MB per file and 2,000 uploads. Verified (snippet, secondary sources), [Xataka](https://www.xatakandroid.com/aplicaciones-android/google-play-books-ahora-permite-subir-libros-de-hasta-100-mb-por-archivo-el-doble-que-antes).

### PocketBook Reader app (Android, iOS)

- Free PocketBook Cloud syncs library, positions and settings with PocketBook e-ink devices. Verified (vendor), [pocketbook.ch](https://pocketbook.ch/en-ch/news/unlock-the-full-potential-of-your-pocketbook-ch).
- Still updated in late 2025. Verified, [APKMirror](https://www.apkmirror.com/apk/pocketbook-sa/pocketbook-reader-pdf-epub-fb2-mobi-audio/pocketbook-reader-pdf-epub-fb2-mobi-audio-2-07-15219-release-release).
- iOS reviewers praise it, but also call its sync "completely terrible" and say an update made it unusable. Verified, [App Store](https://apps.apple.com/us/app/id805488884).

### Apple Books

Not researched: Readmax does not target Apple devices. Reviewers widely criticized iOS 26's Liquid Glass design for legibility, though not Books in particular. Verified, [MacRumors](https://www.macrumors.com/2025/09/17/ios-26-liquid-glass-critiques/).

### Boox NeoReader (Boox e-ink devices)

- Faster PDF crop and reflow than KOReader for one-off scans.
- Weak EPUB styling: it ignores publisher fonts and CSS, clamps margins, and its dark mode inverts the page and leaves ghosting.
- Its watched-folder import creates duplicates and keeps entries for deleted files. Highlights sync through a Boox account.
- Verified, [futurion, Aug 2026](https://futurion.blog/koreader-vs-boox-neoreader-sideloaded-libraries-when-the-vendor-app-fights-epub/).

### Foliate (Linux) and Thorium (Windows, macOS, Linux)

- **Foliate:**
  - GTK4 app on foliate-js, GPL-3.0.
  - 3.0 dropped continuous scroll and CBR, CBT and CB7.
  - 3.2.0 improved PDF. No sync.
  - Verified, [GitHub](https://github.com/johnfactotum/foliate), [releases](https://github.com/johnfactotum/foliate/releases).
- **Thorium:**
  - Electron app on Readium, BSD-3.
  - Built for accessibility (NVDA, JAWS, Narrator) and supports LCP DRM.
  - Telemetry on by default. No sync.
  - Verified, [GitHub](https://github.com/edrlab/thorium-reader).
  - One reviewer calls its settings "scattered and obscure". Verified, [MacUpdate](https://thorium-reader.macupdate.com/).

### Calibre and its viewer

- Metadata sources: Amazon, Google, Open Library, Edelweiss and plugins. Verified (snippet), [DeepWiki](https://deepwiki.com/kovidgoyal/calibre/5.4-metadata-sources), [plugin index](https://plugins.calibre-ebook.com/).
- Calibre cannot skip folders or file types while it scans a device; it scans first and excludes afterwards. Verified (snippet), [MobileRead](https://www.mobileread.com/forums/showthread.php?p=3972159).
- Its viewer reads aloud with word highlighting and has a highlights panel. Verified, [manual](https://manual.calibre-ebook.com/viewer.html). Older bugs: lost highlights, read-aloud glitches. Verified, [Launchpad](https://bugs.launchpad.net/bugs/2033981).
- Calibre-Web Automated adds an ingest folder, duplicate detection, KOReader sync, Kobo sync and Hardcover progress. Verified (snippet), [CWA README](https://raw.githubusercontent.com/crocodilestick/Calibre-Web-Automated/main/README.md).

### Comic readers: Mihon, Kavita, Komga, others

- **Mihon:**
  - Modes: paged RTL, LTR or vertical, long strip, long strip with gaps.
  - Page handling: crop borders, split or rotate wide pages, six scale types including smart fit.
  - Six tap-zone presets, volume keys, an e-ink flash.
  - Verified, [Mihon reader settings](https://mihon.app/docs/guides/reader-settings).
  - No dual-page view. Images sometimes fail to load. Verified, [FAQ](https://mihon.app/docs/faq/reader).
  - Recommends folders or CBZ over RAR for speed. Verified, [local source guide](https://mihon.app/docs/guides/local-source/).
- **Kavita:**
  - Every series must have its own folder. Glob excludes, cover file names, and minute-precision change detection, which can miss renames. Verified, [Kavita scanner](https://wiki.kavitareader.com/guides/scanner/).
  - Users say its double-page mode pairs pages wrong and point to Komga's "with cover" and "no cover" modes as better. Verified (snippet), [Kavita #2750](https://www.github.com/Kareadita/Kavita/discussions/2750).
- **Komga:**
  - Each subfolder becomes a series.
  - Metadata comes from ComicInfo.xml, EPUB OPF and series.json. ComicInfo also gives collections and read lists.
  - A deep scan catches what a normal scan misses.
  - Verified, [Komga docs](https://komga.org/docs/guides/scan-analysis-refresh).
  - Optional duplicate detection by file hash. Verified, [Komga duplicates](https://komga.org/docs/guides/duplicate-files).
- **Others:** Perfect Viewer (Android, "very fast"), CDisplayEx (Windows and Android, freemium) and YACReader (desktop, free; one user says the UI is lacking). Verified (snippet, weak source), [AlternativeTo](https://alternativeto.net/software/perfect-viewer/).

## Technical findings that shape Readmax

### Engines and licenses

- **foliate-js:**
  - MIT. Reads EPUB, MOBI, AZW3, FB2 and CBZ, with experimental PDF through PDF.js. Verified, [README](https://github.com/johnfactotum/foliate-js).
  - Its CBZ reader keeps image files, sorts them naturally, and uses the first as the cover. It has no ComicInfo.xml, no spread or direction settings and no webtoon mode. Verified, [comic-book.js](https://github.com/johnfactotum/foliate-js/blob/main/comic-book.js).
  - Its image extension match may be case sensitive, which would skip `.JPG` files. Assumed: check the code in M2.
- **CBR and CB7:** Verified (snippets).
  - libarchive-wasm is MIT and reads RAR4, RAR5 and 7z.
  - rar-stream is MIT, with RAR5.
  - The RARLAB UnRAR license is not free software and conflicts with the GPL. See [SPDX](https://spdx.org/licenses/UnRAR.html), [Fedora](https://fedoraproject.org/wiki/Licensing/Unrar).
- **PDF engines:** Verified (snippets, anecdotes rather than benchmarks).
  - **Speed:** MuPDF is fastest, then PDFium, then PDF.js ([PDFium group](https://groups.google.com/g/pdfium/c/_zi2mMDiyjo), [Bugzilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1875547), [Dropbox](https://dropbox.tech/infrastructure/improving-document-preview-performance)).
  - **Licenses:** MuPDF is AGPL or paid ([Artifex](https://artifex.com/licensing)).
  - **PDF.js limits:** it draws each page onto one canvas with no tiling, so huge pages can fail ([Apryse](https://apryse.com/blog/pdf-js/pdf-js-reliability-benchmark)).
  - **PDF.js annotations:** it can save highlights, ink, text and stamps into the PDF ([Mozilla](https://support.mozilla.org/kb/view-pdf-files-firefox)). An old FAQ that says otherwise is **false** today.
  - **pdfium-render on Android:** it must ship its own libpdfium, and it serializes calls ([docs](https://docs.rs/crate/pdfium-render)).
  - **Zotero users** report slow PDF.js rendering and slow freehand drawing on big files ([Zotero forum](https://forums.zotero.org/discussion/comment/478961/)).

### Sync

- **Positions:**
  - An EPUB CFI does not depend on pagination. Verified, [IDPF spec](https://idpf.org/epub/linking/cfi/).
  - Saving a new CFI after every resize, with last-write-wins, let a phone overwrite newer PC reading. Verified (snippet), [PR](https://github.com/mariusq/tmw-lib-reader/pull/1).
  - Converting percentages between apps made positions drift back. Verified (snippet), [omnibus #2699](https://github.com/omnibus-library/omnibus/issues/2699).
  - Different apps lay out pages differently, so positions land about one page off. Verified (snippet), [crosspoint #61](https://github.com/crosspoint-reader/crosspoint-reader/discussions/61).
- **Google Drive app-data folder:**
  - Hidden from the user and other apps. Uses a non-sensitive scope. Verified, [guide](https://developers.google.com/workspace/drive/api/guides/appdata).
  - Rate limit: 325k quota units per user per minute. Going over returns 403 or 429, and the app must retry with backoff. Verified, [limits](https://developers.google.com/workspace/drive/api/guides/limits).
  - The data counts against the user's 15 GB. Verified (snippet).
- **OneDrive app folder:**
  - Visible to the user. Supports delta queries for change tracking. Verified, [Microsoft docs](https://learn.microsoft.com/en-us/onedrive/developer/rest-api/concepts/special-folders-appfolder).
  - The free plan has 5 GB. Assumed.
- **Dropbox app folder:** an app in development can link 500 users. Production review is needed within two weeks of reaching 50. Verified, [Dropbox guide](https://docs.dropboxapi.com/dropbox-api/docs/developer-resources/developer-guide).
- **Syncthing:** the official Android app stopped in Dec 2024; a fork continues. Verified (snippet), [repo](https://github.com/syncthing/syncthing-android).

### Android storage

- **All-files access:**
  - Play allows it for file managers, backup apps and similar, but does not list ebook readers. Verified, [Play policy](https://support.google.com/googleplay/android-developer/answer/10467955).
  - The permission reaches all shared storage, but not `Android/data`. Verified, [Android docs](https://developer.android.com/training/data-storage/manage-all-files).
- **SAF listing is slow:**
  - About 45 s for 1,000 files on a Galaxy S8. Verified (snippet), [CommonsWare](https://commonsware.com/blog/2019/12/14/scoped-storage-stories-listfiles-woe.html).
  - The fix is `DocumentsContract` queries instead of `DocumentFile` loops. Verified (snippet), [CommonsWare](https://commonsware.com/blog/2019/11/23/scoped-storage-stories-documentscontract.html).
- **Persisted folder grants:** apps can keep up to 512 on Android 11+. Assumed (check the ContentResolver docs).

### E-ink

- **A user wishlist** for another reader, with reasons: Verified, [bookorbit #7](https://github.com/bookorbit/bookorbit-android-support/issues/7).
  - A pure black-and-white UI.
  - No animations, because they cause "severe ghosting and slow refresh cycles".
  - Hardware and volume keys that suppress the volume overlay.
  - A full refresh every N turns through the Onyx EpdController.
- **Boox:** Boox lets users set the refresh mode per app, and the Onyx SDK has a WebView contrast option. Verified (snippet), [FineNotes PR](https://github.com/Joost-8/FineNotes/pull/313).
- **A Tauri reader on a Boox Go 6:**
  - Stalled for over 1 s on JavaScript unzip and hashing work.
  - Took about 1.5 s to inflate one 870 KB image.
  - Native browser APIs fixed it.
  - Verified, [maibuk PR #918](https://github.com/M4ss1ck/maibuk/pull/918).
- **General:** apps built for LCD screens feel slow on e-ink. Verified, [Android Authority](https://www.androidauthority.com/my-e-ink-hot-take-3597945/).

### Newer readers to watch

- **Torto:** Windows, macOS and Android, with a focus mode. v0.11.0 shipped Dec 2026. Verified (snippet), [GitHub](https://github.com/TortoTech/torto).
- **LightRead:** many formats, TTS, PDF translation and multi-device sync. Verified (title only), [GitHub](https://github.com/yzfly/LightRead).
- **maibuk:** a Tauri Android reader, the same stack class as Readmax. Verified, [PR #918](https://github.com/M4ss1ck/maibuk/pull/918).
- **CrossPoint Reader:** open firmware for ESP32 e-ink devices, with its own sync. Verified, [crosspoint-sync](https://github.com/crosspoint-reader/crosspoint-sync).

## Media coverage used

| Outlet                | Date     | Topic                                                   | Link                                                                                                                                                                                                                               |
| --------------------- | -------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BGR                   | Apr 2026 | Legacy Kindle for PC retired; Windows 11-only successor | [bgr.com](https://bgr.com/2156691/kindle-for-pc-app-discontinued-replacement/)                                                                                                                                                     |
| The eBook Reader blog | May 2025 | Amazon closing Kindle backup routes                     | [the-ebook-reader.com](https://blog.the-ebook-reader.com/2025/05/05/amazon-closing-android-loophole-that-allows-backing-up-kindle-ebooks/)                                                                                         |
| Android Authority     | 2025     | Kindle DRM loophole, harder backups, e-ink apps         | [1](https://www.androidauthority.com/kindle-app-drm-loophole-3554844/), [2](https://www.androidauthority.com/amazon-kindle-e-books-drm-harder-to-backup-3601341), [3](https://www.androidauthority.com/my-e-ink-hot-take-3597945/) |
| Tom's Guide           | Unknown  | No in-app book purchases in Kindle on Android           | [tomsguide.com](https://www.tomsguide.com/news/amazon-just-made-the-kindle-app-on-android-worse-heres-how)                                                                                                                         |
| futurion blog         | Aug 2026 | KOReader vs Boox NeoReader                              | [futurion.blog](https://futurion.blog/koreader-vs-boox-neoreader-sideloaded-libraries-when-the-vendor-app-fights-epub/)                                                                                                            |
| MakeTechEasier        | Unknown  | Readest review                                          | [maketecheasier.com](https://maketecheasier.com/readest-ebook-reader/)                                                                                                                                                             |
| MacRumors             | Sep 2025 | iOS 26 Liquid Glass criticism                           | [macrumors.com](https://www.macrumors.com/2025/09/17/ios-26-liquid-glass-critiques/)                                                                                                                                               |
| It's FOSS             | 2024     | Syncthing Android app discontinued                      | [itsfoss.com](https://itsfoss.com/news/syncthing-android-app-no-more/)                                                                                                                                                             |
| Xataka                | Unknown  | Play Books 100 MB upload limit                          | [xatakandroid.com](https://www.xatakandroid.com/aplicaciones-android/google-play-books-ahora-permite-subir-libros-de-hasta-100-mb-por-archivo-el-doble-que-antes)                                                                  |
| opensource.com        | Oct 2019 | Open-source Android readers (older)                     | [opensource.com](https://opensource.com/article/19/10/open-source-ereaders-android)                                                                                                                                                |

Listicles such as itechguides, shopsavvy, softwaretestinghelp and a sponsored drfone page came up in searches. They were not used as evidence.

## User voice: where opinions came from

| Source                        | What it gave                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| MobileRead forums             | Moon+ ads and offline check, series grouping pain, ReadEra phantoms and sync, Calibre scan limits, KOReader hash issues          |
| Play Store review aggregators | Ratings and recurring themes for Moon+, ReadEra and Librera                                                                      |
| App Store reviews             | PocketBook sync complaints                                                                                                       |
| GitHub issues and discussions | Readest's most-wanted features and recent bugs, Kavita spread pairing, sync position bugs in several projects, an e-ink wishlist |
| Zotero forums                 | PDF.js speed on large files                                                                                                      |
| AlternativeTo                 | Short reviews of Readest, KOReader, YACReader and others                                                                         |
| The Readmax founder           | Moon+'s old UI, its scan of every PDF, no Windows sync                                                                           |

## Gaps in this research

- **Reddit:** the research tools could not reach it, so no Reddit threads are included and there are no counts of how often each complaint appears. A follow-up pass in a browser could fill this.
- **Apps barely covered:** no checked feature lists for Xodo, Adobe Acrobat, Perfect Viewer, CDisplayEx or ComiCat.
- **No measurements:** no page-turn or battery numbers for WebView readers on e-ink. M1 measures this for Readmax.
- **Readest:** its yearly prices, and whether its native apps work with a self-hosted backend, are unknown.
