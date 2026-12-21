# Readmax on the web: design note (option A approved 2026-12-21)

The user asked on 2026-12-13 for "readmax on website": open Readmax in a
browser, from any computer, with nothing to install.

## What it costs

The page talks to Rust through 45 distinct `invoke` calls (verified: a grep
of `src` on 2026-12-13), backed by 53 Rust commands, and 15 page files import
Tauri packages. A browser has none of them. Each one needs a browser version
or has to be dropped on the web:

| Area                                  | Browser stand-in                                                                                                           | Status   |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------- |
| Reading (foliate-js)                  | Runs in a browser already: it is the same page                                                                             | Verified |
| Library database (SQLite in Rust)     | IndexedDB, or SQLite compiled to WebAssembly on OPFS                                                                       | Assumed  |
| Library folders, scan rules, rescans  | Folder access works only in Chromium (`showDirectoryPicker`; Chrome on Android from 132). Firefox and Safari: upload files | Verified |
| Covers from PDFs                      | Already drawn in the page (`pdfs_without_cover`, `save_cover`); stored in OPFS instead                                     | Assumed  |
| Online library downloads              | Gutenberg's book files send no CORS header (DECISIONS, 2026-12-13), so a browser cannot fetch them without a proxy         | Verified |
| Word meaning (WordNet in Rust)        | Ship the word list as a static file, or drop it on the web                                                                 | Unknown  |
| Google Drive sign-in (tokens in Rust) | Google's browser sign-in                                                                                                   | Assumed  |
| Updater, tray, system bars            | Not needed on the web                                                                                                      | n/a      |

## What matters, in order

1. Free to host and run (user rule).
2. Your books stay yours: no server that stores other people's files.
3. One code base: the web build reuses the page, with a second backend behind
   the same calls, not a fork.
4. Works in Chrome on a PC at least; Firefox and Safari can do less.
5. Small first step that is useful on its own.

## Options

| Option                                                                              | Free                                                          | No book server | One code base                         | Effort  |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------- | ------------------------------------- | ------- |
| A. Reader only: open a file, read it, position kept in the browser                  | Yes, static hosting (GitHub Pages, Cloudflare Pages): assumed | Yes            | Yes: reader screen only               | Small   |
| B. Full app in the browser: library in IndexedDB or OPFS, folders in Chromium       | Yes, static hosting: assumed                                  | Yes            | Yes: a `web` backend for the 45 calls | Large   |
| C. Hosted library: books uploaded to a server, read from anywhere                   | No: storage and bandwidth cost money                          | No             | Needs a server and accounts           | Largest |
| D. Use Readest's web app (prior art: it runs in a browser and syncs books, assumed) | Free tier with a cloud quota (user review, not checked)       | No             | Not Readmax                           | None    |

## Recommendation

**A first, growing into B.** A is a few days of work and useful at once: open
any EPUB or PDF from any computer. B comes in steps after it (library, then
folders, then Online library through a small proxy). Books follow you between
devices through Drive sync (milestone 5), not through a Readmax server.

- Runner-up: B in one go. Same end, but nothing ships for weeks.
- What would change it: if the user mainly wants their phone library on a PC,
  Drive sync (milestone 5) matters more than the web build, and should come
  first.

## Questions for the user

- Do you want to read your own library from another computer (needs sync), or
  open a book quickly without installing anything (A is enough)?
- Is a `github.io` address fine, or do you want your own domain (about
  USD 10 a year, a cost you would approve)?

## Decision (2026-12-21)

The user approved option A with "make web version, notify user with
download". That answers both questions: a quick reader with nothing to
install, and the free domain readmax.shiroorkar.com, which was already live
(no cost).

Built as:

- `vite build --mode web` (`npm run build:web`) aliases the Tauri modules to
  stand-ins in `src/web/`. `src/web/backend.ts` answers the reader's calls:
  book bytes in IndexedDB, entries and places in localStorage, the newest 5
  books kept. Every other command rejects with "needs the Readmax app".
- The web root is `src/web/WebApp.tsx`: open a file, read it with the same
  `ReaderScreen`, reopen kept books. The library screen is not mounted, so
  folders, sync, share, catalogs, internet, updater and sign-in never show.
  Define and Add font are hidden (`__WEB__`); Search opens Google in a tab.
- A dismissible notice links to the latest release; the dismissal is kept.
- `.github/workflows/pages.yml` serves it at `/app/` beside the homepage.
