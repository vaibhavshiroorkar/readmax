# Pending work

Milestones run in order. Each ends with a version tag. Finished items move to [CHANGELOG.md](CHANGELOG.md).

## M3: Library (v0.4.0)

- [ ] Pick folders to watch. Scan nothing until the user does.
- [ ] Import preview with exclude rules: globs, minimum PDF size or page count, per-folder ignore file.
- [ ] SQLite index, partial-MD5 content hash, duplicate detection, missing-file flags.
- [ ] Cover thumbnails cached on disk.
- [ ] Series fallback chain: EPUB3 collection, Calibre series, ComicInfo.xml, folder name, filename.
- [ ] Shelves, tags, search and sort.
- [ ] Watch folders on Windows.

## M4: Android (v0.5.0)

- [ ] First, measure page turns and folder scans on the user's phone, and on an e-ink device if one is available. Steps are in the README under Benchmarks. This confirms or reverses the provisional Android go in [DECISIONS.md](DECISIONS.md); a no-go means a native reader view for e-ink before the rest of M4.
- [ ] Grow the `library` plugin into the real scanner: background `DocumentsContract` walk, index, rescan only folders whose last-modified time changed (check that SAF reports it reliably).
- [ ] Respect system bar insets. With targetSdk 35 and up, Android draws the app edge to edge, and the top bar sits under the status bar today.
- [ ] Android build job in CI.
- [ ] Volume-key paging.
- [ ] E-ink mode: no animation, contrast theme, full refresh every N turns.

## M5: Sync (v0.6.0)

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

## Release follow-ups (suggestions)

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
- Reading statistics.
- PDF reflow (spike first), end-to-end encrypted sync, KOSync compatibility, Boox refresh control, OPDS and Calibre import.
- Choose the app's own license before any public release.
