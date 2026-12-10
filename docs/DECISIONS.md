# Decisions

Dated, newest last. Each entry says what was decided, why, and what would change it.

## 2026-12-10: Build a new app instead of forking Readest

ReadMax is a new codebase on Tauri 2, with foliate-js (MIT) for EPUB and CBZ and PDF.js (Apache-2.0) for PDF.

- **Why:** the library and free sync are what set ReadMax apart, so they should be designed from scratch. Forking [Readest](https://github.com/readest/readest) would lock the app into AGPL-3.0 (verified, its README).
- **Runner-up:** fork Readest. It already has a working modern reader.
- **Rejected:** Kotlin Compose Multiplatform. It feels most native on Android, but it has no good EPUB engine on Windows (assumed).
- **Would change it:** if the M1 spike shows the WebView is too slow on e-ink.

## 2026-12-10: Where ReadMax competes

Competitor research found four gaps (full research in [COMPETITORS.md](COMPETITORS.md)):

1. **Free sync through the user's own cloud.** Android readers sync only Android to Android. Readest charges $4.99/mo or more to use your own cloud (verified, [readest.com/pricing](https://readest.com/pricing)).
2. **A library that copes with a messy phone.** Common failures elsewhere: junk files from blind scans, ghost entries, wrong series, no exclude rules (verified, [MobileRead](https://www.mobileread.com/forums/showthread.php?t=352419)).
3. **Comics done properly.** foliate-js has basic CBZ only: no webtoon mode, no ComicInfo.xml, no CBR (verified, [comic-book.js](https://github.com/johnfactotum/foliate-js/blob/main/comic-book.js)).
4. **E-ink from day one.** Readest only started its e-ink work in Sep 2026 (verified, [releases](https://github.com/readest/readest/releases)).

Readest ships every 2 to 3 weeks, so ReadMax stays focused on these gaps rather than matching it feature for feature.

## 2026-12-10: Frontend is React + Vite + TypeScript

- **Why:** it has the largest ecosystem, and foliate-js works with any framework.
- **Runner-up:** Svelte, for a smaller bundle.
- **Would change it:** if the M1 measurements show bundle or render cost matters on e-ink.

## 2026-12-10: Books are identified by content hash, not path

ReadMax uses a partial MD5 of the file content, the same scheme as KOReader.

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
  - "Furthest wins", as in KOSync and Readest, blocks rereading.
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
