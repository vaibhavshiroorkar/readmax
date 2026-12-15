# Internet tab: book websites inside Readmax

Approved by the user on 2026-12-15 ("Approve, build it").

The user asked on 2026-12-13 to use Online library "as browser like anna
archive, z library", and on 2026-12-14 for an "internet tab on the left for
anna archive and stuff". That settles this note's old question: they want a
place inside the app, in the side menu, not links out to their own browser.

The 2026-12-12 decision stands (DECISIONS, "online catalogs: legal defaults,
any source the user adds"): Readmax ships no shadow library as a preset. The
user adds any site they choose, as they would in a browser.

## What matters, in order

1. **Inside the app.** The site shows in Readmax, under an Internet item in
   the side menu. The user's words.
2. **Lands in the library.** A downloaded book goes into a library folder
   and shows up without the user moving files.
3. **Both platforms.** Windows and Android.
4. **Safe.** A site's page can never call Readmax's own commands or write
   outside the chosen library folder.
5. **Sites work.** Logins, captchas and "checking your browser" pages pass.
6. **Small to build and keep working.**

## What the spike found

Read in the Tauri 2.13.0 and wry 0.58.2 sources (the versions in
`Cargo.lock`), and run on Windows:

- **Windows downloads: verified (source).** WebView2's `DownloadStarting`
  event hands Tauri the suggested path, and `on_download` may rewrite it
  before the download starts, or cancel it (`wry/src/webview2/mod.rs`, lines
  906 to 985). The suggested name comes from the server's
  `Content-Disposition`.
- **Windows run: verified (2026-12-14).** A throwaway build added a child
  web view to the main window (Tauri's `unstable` feature, `add_child`) at
  Project Gutenberg's Alice page and followed its EPUB link. `on_download`
  saw WebView2's default, `Downloads\pg11.epub`, moved it to a test folder,
  and the 136 KB file arrived there whole (it starts with `PK`).
- **Remote pages cannot call Readmax: verified (source).** Tauri rejects
  every command from a remote origin, the app's own and plugins' alike,
  unless a capability lists that URL under `remote`
  (`tauri/src/webview/mod.rs`, `on_message`, and its test
  `remote_origin_blocked_for_custom_commands_without_app_manifest`).
  Readmax's capabilities list no remote URLs. The same run
  checked it: the Gutenberg page called `recent_books` and got "not
  allowed" (verified, run log).
- **Android: Tauri cannot host a second web view: verified (source).** wry
  keeps one web view per Android activity (`WEBVIEW_ATTRIBUTES` is keyed by
  activity id), `new_as_child` just calls `new`, and wry's Android code has
  no download hook at all.
- **Android: a plain `android.webkit.WebView` from the library plugin can.**
  Readmax's own Kotlin plugin can lay a native web view over the app and
  catch downloads with `WebView.setDownloadListener` (assumed: a standard
  Android API since level 1; checked when built). The download then goes
  through the code that already saves Online library books into a library
  folder (`CatalogHttp.kt`), with the site's cookies from Android's shared
  `CookieManager`.
- **Android: reading Chrome's downloads: assumed no.** Since Android 11 an
  app sees only its own files in `Download` without "All files access",
  which Google Play restricts. The folder picker also refuses the `Download`
  root (verified on the emulator, PENDING, Welcome screen item).

## Options

| Option                                                                                           | Inside the app                                             | Lands in library                                                                     | Both platforms                                                      | Safe                                                      | Sites work                                                                        | Effort                                       |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------- |
| A. Saved sites open in the user's browser (Custom Tab on Android); Readmax scans `Download`      | No (verified: another app's tab)                           | Windows yes (assumed); Android no, see "reading Chrome's downloads"                  | Windows only, in effect (assumed)                                   | Yes: Readmax shows no page (verified)                     | Yes: a real browser (assumed)                                                     | Small (assumed)                              |
| B. The same, plus "Open with Readmax" for EPUB and PDF, which copies the file into the library   | No (verified)                                              | Yes, after the user taps Open and picks Readmax (assumed)                            | Yes: an Android intent filter, a Windows file association (assumed) | Yes (verified)                                            | Yes (assumed)                                                                     | Small to medium (assumed)                    |
| C. In-app web view: Tauri child web view on Windows, a native WebView from the plugin on Android | Yes (verified on Windows by the spike, assumed on Android) | Yes, straight into the folder (verified on Windows by the spike, assumed on Android) | Yes (verified on Windows; Android assumed, standard WebView API)    | Yes: no IPC for remote pages (verified, source and spike) | Mostly: a WebView passes most checks (assumed); "Open in browser" covers the rest | Large: two native halves (assumed)           |
| D. A second Tauri web view on Android                                                            | Yes                                                        | No download hook (verified, source)                                                  | No: one web view per activity (verified, source)                    | Yes (verified)                                            | n/a                                                                               | Not possible without patching wry (verified) |
| Simplest: an Internet list whose sites open in the browser, nothing else                         | No (verified)                                              | No: the user moves files (verified)                                                  | Yes (verified)                                                      | Yes (verified)                                            | Yes (assumed)                                                                     | Tiny (assumed)                               |

## Recommendation: C

Only C meets the first criterion, which is the user's own request. The cost
is real: two native halves (Rust on Windows, Kotlin on Android) behind one
page.

- Runner-up: B. It keeps the real browser, but the book is one app away.
- What would change it: if the Android web view fails the sites the user
  uses (a captcha loop, say), the Android half falls back to B, and Windows
  keeps C.
- Not D: wry would need a patch for each Tauri update.

## The design

**Side menu.** An "Internet" item below Online library.

**Site list.** Saved sites, each a name and a link, kept per device like the
catalogs (`localStorage`). Add a site (a link, a name; only `http` and
`https`), remove one. The list starts empty. Below it, "Save books to"
picks the library folder, the same control as Online library.

**An open site.** A bar at the top, drawn by Readmax's own page: close (back
to the list), back, reload, the site's address, "Open in browser". Under the
bar the native web view fills the rest of the screen. The page tells Rust
the web view's rectangle when the window or the bar changes size. While the
side menu or a sheet is open, the web view hides: it draws over the page.

- Android Back steps back in the site, then closes it.
- A link that opens a new window opens in the same web view.
- Only `http` and `https` pages load; anything else is refused.

**Downloads.**

- Windows: `on_download` takes the server's suggested name. A book format
  Readmax opens goes into the chosen folder under that name, cleaned by
  `catalog::name::file_name`, with " (2)" when taken (`free_path`). Anything
  else is cancelled, with a note: "Readmax saves books only (EPUB, PDF, CBZ,
  ...)".
- Android: the download listener hands the link, type and
  `Content-Disposition` to the page, which asks Rust to save it. Rust names
  the file with the same code and the plugin saves it into the folder with
  the site's cookies and user agent.
- Both: a note shows "Saving ..." then "Saved as ..."; the folder rescans, so
  the book appears in the library.

**What stays out:** tabs inside the Internet view, bookmarks within a site,
history, a site search box, and presets of any site.

## Security (goes into SECURITY.md)

- The web view loads untrusted pages. It gets no IPC: Tauri refuses remote
  origins (verified, source), and on Android it is a plain WebView with no
  JavaScript interface. Its window or view has no capability.
- Downloads land only in the chosen library folder, under a name Readmax
  builds, and only book formats. A path from the site is never used.
- Only `http` and `https` load in the web view.

## Checks

- Rust tests: the Content-Disposition name, the book-format check, the
  rename into the folder.
- TypeScript tests: the site list (add, reject a non-web link and a
  duplicate, remove), the web view rectangle.
- Windows: open Project Gutenberg as a site, download Alice, see it in the
  library.
- Android emulator: the same, plus Back steps back in the site.
