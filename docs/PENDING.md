# Pending work

Milestones run in order. Each ends with a version tag. Finished items move to [CHANGELOG.md](CHANGELOG.md).

## M4: Android (v0.5.0)

You test by installing APKs on your phone, with no USB. Each step is checked on the Android emulator first. Speed is measured on the phone. No e-ink device is at hand, so e-ink mode is checked in grayscale on the emulator and the phone.

- [ ] **Phone UI pass (next).** The user's verdict on 0.4.4: "not like a normal mobile app", far behind Moon+. On 0.4.6: "the design looks very old school". Proposed look, waiting for the user's go: [design/phone-ui-mockup.html](../design/phone-ui-mockup.html) (monochrome interface, color from covers, system font for the interface, Garamond in the book). The phone shows the desktop page shrunk. Make it behave like an Android app:
  - Library: a top app bar (menu, title, search, overflow menu). The sidebar slides in from the left behind the menu button (the user's choice, not a top bar or bottom tabs). One "+" button for adding a folder or opening a file. Long-press a book for its actions in a bottom sheet. No serif page heading.
  - Reader: full screen. A tap in the middle shows or hides the top and bottom bars. Taps on the edges and swipes turn pages. Font, theme and spacing in a bottom sheet. A progress slider. Volume keys turn pages. The screen stays on while reading.
  - Android back: closes a sheet, then the reader, then the drawer, and only then leaves the app (today it leaves the app from the reader).
  - Touch: 48 dp targets, pressed states, no hover-only controls.
- [ ] **Phone baseline.** You run the page-turn and folder-scan benchmarks on the phone (pick a big book folder for the scan) and paste the results with the phone model: Chrome's reduced user-agent hides the model and Android version. They go into [DECISIONS.md](DECISIONS.md) and confirm or reverse the provisional Android go. A no-go on page turns means a native reader view for Android before the rest of M4.
- [ ] **Rescans on Android.** On app start, on resume and by hand. Skip folders whose last-modified time did not change, if SAF reports it reliably (check on the emulator first).
- [ ] **E-ink mode.** No animation, contrast theme, full refresh every N turns.
- [ ] Android build job in CI.
- [ ] Check that the folder picker accepts a subfolder of `Download` (assumed: only the `Download` root is refused). If many books sit loose in `Download`, say on the welcome screen to move them into a subfolder.
- [ ] A folder that is picked and then cancelled in the preview keeps its read grant. Release it on cancel.
- [ ] "Open a file" on Android: check whether the book still opens after a restart. The dialog plugin's grant may last only until then (unknown).
- [ ] "Buttons don't work" on the user's phone (reported on 0.4.6, "like the contents"). Not reproduced on the emulator: Contents opens and jumps in the sample EPUB and PDF. 0.4.7 shows an error when a contents link leads nowhere. Needs the user's book, phone model and which buttons.
- [ ] Books opened with "Open a file" show their file name with its extension ("Loose Comic.cbz") when the book has no title of its own. Drop the extension.
- [ ] Books opened with "Open a file" from Android's Recent or Downloads views have a URI with no name in it (`document:42`), so their file name in Book details shows that id. Store the provider's display name with the file.

Research still open for M4:

- [ ] **Moon+ gap list.** The user's feature-by-feature comparison with Moon+ Reader: which Moon+ features they use daily. Ranked, it orders the work after the phone UI pass.
- [ ] Research first: mine the 1 to 3 star Play reviews of ReadEra, Moon+ and Readest, plus MobileRead and Reddit threads. Decides: what are the top 10 pains, and which does ReadMax already fix?
- [ ] Research first: a ReadEra deep-dive (features, what its rating praises, document auto-detection, premium price, backup and restore). Decides: what must ReadMax match on day one so a ReadEra user does not feel a downgrade?
- [ ] Research: platform design. Windows 11 Fluent (Mica, focus, scroll) against Material 3 on Android, and how far a WebView app can match each. Decides: keep one shared look (the 0.4.2 choice), or a native-feeling skin per platform?
- [ ] Research: which e-ink devices to test on (Boox, Hisense, Meebook, Bigme), the Onyx SDK for refresh control, and WebView speed on them.

## M5: Sync (v0.6.0)

- [ ] Research first: Google Drive `drive.appdata`. Does it need Google's app verification or a security assessment, and what does an unverified app show users? OAuth from Tauri on Windows (loopback) and Android (custom tab); per-user rate limits. Decides: can a solo developer ship this free, without a scary consent screen?
- [ ] Research first: sync merge rules. How KOSync, Readest and Kindle's Whispersync handle conflicts, and CFI drift between screen sizes. Decides: which rules lose no progress and never jump backwards by surprise?

- [ ] Google Drive sign-in, app-data folder.
- [ ] Per-device append-only change logs, merge on read.
- [ ] Position sync: newest wins, prompt on a large jump.

## M6: Annotations (v0.7.0)

- [ ] EPUB highlights and notes, per-book annotation list.
- [ ] Annotation sync, merged as a set by ID.

## v1.0.0: daily driver

- [ ] A week of real reading on the phone and the PC. Every bug found gets a regression test.

## Reader follow-ups (found in M2, not yet scheduled)

- Automate the in-app checks done by hand in M2 (CSP blocks the scripted EPUB; EPUB, PDF and CBZ open; position restores) as a script that drives the app over WebView2 remote debugging, and run it in CI.
- `tauri dev` does not apply the CSP (Tauri loads the Vite page directly), so book scripts run in dev builds. Find a way to enforce it in dev, or keep dev for trusted books only.
- `read_book` sends the whole file over IPC. Fine for books; a 500 MB PDF would sit in memory twice. Stream it if large PDFs feel slow.
- Open MOBI, AZW3 and FB2 too: foliate-js reads them, but M2 offers and tests only EPUB, PDF and CBZ.
- Drag a file onto the window to open it. Rust must register the dropped path, not the page.
- Progress slider, PDF zoom beyond the two fit modes, dark mode for PDF and comic pages.
- In two-page spreads the bar shows one page number; show both.
- Reader defaults: about 65 characters per line; light, sepia and dark themes that follow the system; a progress line that cycles page, percent, time left in chapter and time left in book.
- Research: typography. Hyphenation in a WebView (CSS `hyphens` per language, or Hyphenopoly), justification quality, bundled OFL fonts, dyslexia-font evidence, CJK and RTL text. Decides: which fonts and defaults ship.

## Library follow-ups (found in M3, not yet scheduled)

- Watch for another unexplained loss like the M3 dev database wipe (see DECISIONS.md, 2026-12-11 M3 library design). If it happens, keep the database, WAL and backup files before relaunching, and replay the WAL commit by commit.
- Books opened with "Open a file" have no library folder. They are never rescanned or watched, so a change on disk shows only when the book is opened.
- PDFs over 64 MB skip the page-count rule. A streaming page count (read only the trailer and page tree) would cover them.
- Edit a book's title and author in the details panel (the store already supports it).
- An "inbox" folder: ReadMax watches it, hashes each new book, reads its metadata, and moves it to Author/Series/NN Title in the library. A book whose hash is already in the library is skipped. (User idea.)
- "Next in series": suggest the next unread book of a series you are reading. (User idea.)
- Research: 10,000-book performance (SQLite queries, grid virtualization, cover cache size). Decides: does every interaction stay under 100 ms?
- Research: metadata sources (Open Library, Google Books, Hardcover): terms, limits, quality, and ISBN extraction from EPUB and PDF. Decides: which source fills missing covers and series, free and legally?
- Pick a cover image by hand, and a "regenerate covers" action.

## Release follow-ups (suggestions)

- Research before any public release: a trademark and store search for "ReadMax" (US, EU, India, Google Play, Microsoft Store). Renaming late is costly.
- Research: import from rivals. Backup formats of Moon+ (.mrpro), ReadEra and KOReader (`.sdr` sidecar folders): can ReadMax import positions, highlights and shelves in one step? Possibly the strongest growth lever.
- Research: distribution (Play Store requirements, F-Droid rules, Microsoft Store against the NSIS installer, code-signing options such as Azure Trusted Signing or SignPath for open source).
- Research: the app licence (GPL, MPL, MIT or source-available) and what each means for forks and a paid store version. Feeds "Choose the app's own license" below.
- Research: pricing (one-time, pay what you want, donations, a Pro unlock) against Moon+ Pro, ReadEra Premium and Readest, and store fees.
- Research: privacy paperwork for a free app whose data stays in the user's own Drive (GDPR, Play data safety form, privacy policy).
- Research: launch. How Readest and KOReader grew, and what 30-second demo convinces people.
- Watch Readest every month (roadmap, releases, open issues) for anything that changes ReadMax's edge.

- Code-sign the Windows installer so SmartScreen stops warning. Needs a paid certificate, so it waits for the public release and your OK on the cost.
- Make publishing fully automatic with a fine-grained token scoped to readmax-releases, if the local `release:publish` step becomes a chore.
- On Android, show "a new version is available" in the app for people who do not use Obtainium.

## After 1.0 (suggestions, in priority order)

- WebDAV and OneDrive sync providers.
- PDF annotations saved into the file, PDF margin crop.
- Comics: RTL manga, spreads with cover offset, webtoon strip, crop borders, CBR and CB7.
- Global annotation library with Markdown and Obsidian export.
- Dictionary lookup, system TTS.
- Online metadata fetch (Open Library, Google Books).
- Reading statistics for every book, sideloaded included: time read, pace, streaks, books finished. Kindle keeps almost none, and Kobo's cover only its own store.
- Book suggestions from your reading history, computed on the device, optionally with Open Library or Hardcover data. Free tiers only, no paid LLM. Research first: on-device methods and the terms of any rating source. (User idea.)
- Research before these: PDF quality (large scanned PDFs, margin crop, reflow without AGPL code, OCR layers); comics (webtoon scroll, RTL manga, spreads, CBR without the non-free UnRAR licence); TTS and accessibility (offline system voices, screen readers in foliate-js, WCAG contrast per theme).
- PDF reflow (spike first), end-to-end encrypted sync, KOSync compatibility, Boox refresh control, OPDS and Calibre import.
- Choose the app's own license before any public release.
