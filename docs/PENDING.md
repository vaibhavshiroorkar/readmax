# Pending work

Milestones run in order. Each ends with a version tag. Finished items move to [CHANGELOG.md](CHANGELOG.md).

## M1: Spikes, measured before building on them (v0.2.0)

Done when the numbers are in [DECISIONS.md](DECISIONS.md) with a go or no-go on the stack. Windows and the emulator are measured. The real-device runs below decide Android.

- [ ] Measure page turns and folder scans on the user's phone (needs USB debugging). Steps are in the README under Benchmarks.
- [ ] Same on an e-ink device, if one is available.
- [ ] Bump to 0.2.0, tag `v0.2.0`.

## M2: Reader on Windows (v0.3.0)

- [ ] Open EPUB, PDF (PDF.js) and CBZ.
- [ ] Paged and scrolled modes, themes (light, dark, sepia), fonts, margins, line spacing.
- [ ] Tap zones and keyboard paging.
- [ ] Save the position on user page turns only, and restore it on open.
- [ ] Set a Content Security Policy before rendering book content (see [SECURITY.md](SECURITY.md)).

## M3: Library (v0.4.0)

- [ ] Pick folders to watch. Scan nothing until the user does.
- [ ] Import preview with exclude rules: globs, minimum PDF size or page count, per-folder ignore file.
- [ ] SQLite index, partial-MD5 content hash, duplicate detection, missing-file flags.
- [ ] Cover thumbnails cached on disk.
- [ ] Series fallback chain: EPUB3 collection, Calibre series, ComicInfo.xml, folder name, filename.
- [ ] Shelves, tags, search and sort.
- [ ] Watch folders on Windows.

## M4: Android (v0.5.0)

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
