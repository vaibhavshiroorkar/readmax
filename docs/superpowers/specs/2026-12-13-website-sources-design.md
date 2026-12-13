# Online library: website sources (proposal, not approved)

The user asked on 2026-12-13 to keep the OPDS catalogs and also use Online
library "as browser like anna archive, z library": get books from sites that
have no OPDS feed.

This builds on the decision of 2026-12-12 (DECISIONS, "online catalogs: legal
defaults, any source the user adds"): Readmax ships no shadow library as a
preset. The user adds any site they choose, as they would in a browser.

## What matters, in order

1. A downloaded book lands in a library folder and shows up in the library
   without the user moving files.
2. Works on Windows and on Android.
3. The site works: logins, captchas and "checking your browser" pages pass
   (these sites use them, assumed).
4. Small to build and keep working.
5. Nothing in the app names or links a shadow library (Play policy risk,
   assumed; see the 2026-12-12 decision).

## Options

| Option                                                                                        | Lands in library               | Windows and Android                                                                                                | Site works              | Effort             |
| --------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------ |
| A. Saved sites open in your own browser; Readmax picks new books up from Downloads            | Yes, after a scan of Downloads | Yes; Android needs access to the Download folder (assumed)                                                         | Yes: a real browser     | Small              |
| B. "Open with Readmax": the browser's downloaded file opens straight in Readmax and is copied | Yes                            | Android: an intent filter for EPUB and PDF (assumed). Windows: a file association, set by the installer (assumed)  | Yes: a real browser     | Small              |
| C. A browser inside Readmax: a second webview whose downloads go to the library folder        | Yes, directly                  | Windows: Tauri has `on_download` on `WebviewWindowBuilder` (verified in the docs). Android: unknown, needs a spike | Unknown in a WebView    | Large              |
| D. Search those sites from Readmax's own search box (their API or page scraping)              | Yes                            | Yes                                                                                                                | Breaks when they change | Large, and fragile |

## Recommendation

**A and B together.** Online library gets a "Websites" list next to the OPDS
catalogs: a site the user adds opens in their own browser. A book they download
either opens with Readmax (B) or turns up on the next scan of Downloads (A).
Both use the real browser, so logins and captchas work, and both are small.

- Runner-up: C, the in-app browser. It feels most like one app, but it is a
  browser to maintain, and the Android side is unknown.
- What would change it: a spike showing that Tauri on Android can open a second
  webview and catch its downloads. Then C is worth its cost.
- Not D: scraping sites that change often, and building them into the app,
  breaks the 2026-12-12 decision.

## Question for the user

"Like Anna's Archive and Z-Library" can mean two things. Which one?

- A way to get books from those sites into Readmax (this note), or
- Online library looking like them: one search box over all your catalogs,
  results with covers, a download button (a change to the OPDS screens).
