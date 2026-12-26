# Google search in a sheet over the book

Status: approved 2026-12-24, with choice A: a tap on the book closes the
sheet. Planned for 0.5.13.

## What the user asked

"instead of openin google browser, can we keep it like the way you can do
inside google? bottom thing rises up with small google".

So: Search on selected text raises a sheet with Google from the bottom. The
book stays open and visible above it.

This is the web search. Search inside a book (0.5.11) is a different
feature. Here every label says "Google": the sheet's title is "Google", and
the button in the selection bar now reads "Search Google".

## What it looks like

Phone, upright:

```
+----------------------------+      +----------------------------+
| It is a truth universally  |      | It is a truth universally  |
| acknowledged, that a       |      | acknowledged, that a       |
| single man in possession   |      | single man in possession   |
| of a good fortune, must    |      | of a good fortune, must    |
| be in want of a wife.      |      | be in want of a wife.      |
|                            |  ->  +============================+
| However little known the   |      |            ----            |
| feelings or views of such  |      | X  Google             ...  |
| a man may be on his first  |      | [ universally acknowledged]|
|                            |      | All  Images  Videos        |
|  ( Define ... | Search )   |      | First result               |
|                            |      | Second result              |
+----------------------------+      +----------------------------+
     text selected                    drag up: full height
                                      X, Back, drag down: close
```

Phone on its side, and tablet on its side: the sheet comes from the right,
because Chrome has no bottom sheet there.

```
+---------------------------------+------------------+
| It is a truth universally       | X  Google   ...  |
| acknowledged, that a single     | [ universally  ] |
| man in possession of a good     | First result     |
+---------------------------------+------------------+
```

PC:

```
+--------------------------------------------------------------+
| It is a truth universally      | a man may be on his first   |
| acknowledged, that a single    | entering a neighbourhood,   |
| man in possession of a good    | this truth is so well fixed |
|   +======================================================+   |
|   | <  Google                      [ Open in browser ] X |   |
|   +------------------------------------------------------+   |
|   | Google   [ universally acknowledged               ]  |   |
|   | All  Images  Videos                                  |   |
|   | First result                                         |   |
|   | Second result                                        |   |
+---+------------------------------------------------------+---+
```

The web version keeps its new browser tab.

## Decision: A

**What does a tap on the book do while Google is up?**

- A (recommended): it closes the sheet, like every other sheet in Readmax
  and like Google's own. That tap does not turn the page. The book is not
  darkened, so you can still read the visible part.
- B: the book stays live, so you can turn pages with Google open. But the
  sheet hides the lower half of every page, and closing takes a separate
  tap on X.

## How it works on Android

`WebTab.kt` opens a partial Custom Tab for a search. Google's permissions
page and "Open in browser" keep the full tab. No new library is needed:
`androidx.browser` 1.10.0 has every call below (verified in the AAR).

| Point                   | Finding                                                                                                                | Basis                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Height                  | 50% of the screen, the least Chrome allows; can be dragged to full                                                     | Verified: Chrome's guide                                                                                                |
| Requirement             | Needs a Custom Tabs session or a launch for a result                                                                   | Verified: Chrome's guide                                                                                                |
| Older or other browsers | They ignore the request and open the full tab, as today. Chrome needs 107 for the bottom sheet, 120 for the side sheet | Verified: Chrome's guide                                                                                                |
| On its side             | No bottom sheet; a side sheet when the screen is wide enough                                                           | Verified: `CustomTabsIntent` reference. Current Chromium source does allow a bottom sheet there, so versions may differ |
| Split screen            | Full tab                                                                                                               | Verified: Chromium source                                                                                               |

- Launch for a result, not a session. It needs no service connection, and
  `Activity.finishActivity` can then close the tab from Readmax. That should
  give decision A, and stop a second search stacking on the first (assumed;
  the emulator check settles it).
- The selection clears, and that is drawn, before Google opens: Android
  pauses the page under it (changed 2026-12-26 after the emulator check).
- Decision A: a clear view over the book catches the tap and closes the
  sheet. It goes away when Readmax is in front again.
- Decision B needs more: Tauri pauses the book's web view when another
  activity is in front (verified in `WryActivity.kt`), so Readmax would have
  to wake it. Whether pages then turn normally is unknown.
- The side sheet starts at 600dp wide on phones and 840dp on tablets, so an
  upright tablet still gets the bottom sheet.

## How it works on Windows

- The sheet is Readmax's own: grabber, title and buttons in the page. Google
  shows below them in a child web view, as in the Internet tab
  (`src-tauri/src/internet/desktop.rs`). It is a separate web view, so a
  site left open in the Internet tab stays as it was.
- Size: up to 60rem wide, 55% of the window's height, and it follows the
  window. Google's PC page needs that width (assumed; checked in the build).
- The native view always draws above the page. So the sheet slides up first,
  and Google appears when it has landed.
- Links open inside the sheet. "<" goes back. "Open in browser" opens the
  page now showing, in your own browser. Downloads are refused.
- Esc closes it, also after a click inside Google. That page's keys never
  reach Readmax's page, so Rust listens for Esc through WebView2's
  `AcceleratorKeyPressed`, which always reports Esc (verified: Microsoft's
  reference). This names `webview2-com` in `Cargo.toml`; it is already in
  the build through Tauri.
- Closing destroys the web view and gives the keyboard back to the book. The
  book is never resized, so its place cannot move.
- If the web view cannot start, the search opens in the browser as today,
  and the reason is logged.
- You are not signed in to Google in this sheet, and Google may show its
  cookie question once. It shares cookies with the Internet tab, not with
  Readmax's own sign-in.

## Safety

- The page sends the selected text and, on Windows, the sheet's position.
  Rust alone builds the Google link. This does not change.
- The Google view gets no app commands: no capability names a remote
  address. Only `http` and `https` pages load in it.
- `docs/SECURITY.md`: the Search row gains the Windows view and the partial
  tab, and the cookies row gains the sheet.
- `open_google_permissions` and Google sign-in keep the real browser.

## Other ways considered

- A Google panel of our own on Android too, in a plain WebView. It would look
  the same on both. It loses Chrome's sign-in, autofill and ad settings,
  and we would own dragging, the keyboard and Back. Not chosen.
- A separate small window on Windows. Simpler, but it can end up behind
  Readmax and does not rise from the bottom. Not chosen.
- An iframe. Google refuses it.

## Checks

- Page tests: the sheet opens, places the view after it lands, and closes by
  X, Esc and a tap on the book; an error falls back with a message.
- Rust tests: link building stays covered; which addresses may load; the
  sheet's size limits.
- Emulator, with no Google account: half height, drag to full, Back, tap on
  the book, a second search, on its side, and the old WebView device.
- Windows, once test builds are allowed: all buttons, Esc from both sides,
  resizing, and the keyboard turning pages after closing.

## Overlaps

- The `reading-options` chat may add a side panel on PC. This sheet covers
  the bottom of the reader's window and closes when another panel opens, so
  either can ship first.
- Bookmarks and search inside a book may add buttons to the same selection
  bar. This change only alters what Search does.

## Sources

- https://developer.chrome.com/docs/android/custom-tabs/guide-partial-custom-tabs
- https://developer.android.com/reference/androidx/browser/customtabs/CustomTabsIntent
- https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2controller
- Chromium main, `customtabs/features/partialcustomtab/`, read 2026-12-24
