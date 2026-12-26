# More options while reading, on PC and phone

Status: approved 2026-12-24 with every recommended choice ("Approve both").
Release A is built, B to F are not.

The user, 2026-12-24: "The PC view is so limited, we need alot more options I
think for PC and Mobile both while reading right? plan this"

**In short.** Many options already exist, but only in Settings, where you
cannot see your book. The first release brings them into the book and
makes PDF pages dark with a dark theme if you want. The next two
give the PC its own layout, then real keyboard and mouse control. After that:
PDF and comic zoom, settings for one book, and brightness on the phone.

## Decisions for the user

1. **PC options in a panel beside the page?** Recommended: yes, one panel on
   the right that stays open while you read. The other choice is to keep the
   box that covers the page.
2. **Move the PC buttons to the top bar?** Recommended: yes. The bottom bar
   becomes one thin line with the slider. The phone keeps its buttons at the
   bottom.
3. **Mouse wheel turns pages on PC?** Recommended: yes, one page per notch.
4. **Settings for one book: on this device only, or synced?** Recommended: this
   device only. Size and zoom fit a screen, and they do not sync today either.
5. **Leave these out for now?** Recommended: yes to all of auto-scroll, custom
   colours, custom tap areas and a right-click menu. Reasons are below.
6. **The order of the releases**, as listed at the end.

## What an open book offers today

Seen in the browser version of Readmax (`npm run dev:web`), which uses the same
reader, at 1440x900 and 390x844 with the sample EPUB, PDF and CBZ. The rest is
read from the code at 0.5.7. Android-only parts were read, not run.

| Part           | PC and phone today                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top bar        | Back, title, chapter                                                                                                                                                  |
| Bottom bar     | Position slider; Contents, Text, Theme, Layout. PDF and comics: Contents, Theme, Page fit                                                                             |
| Text           | Font, add a font, size, line spacing (3 steps), margins, alignment. Column width from 768 px up                                                                       |
| Theme          | 5 colours, e-ink mode                                                                                                                                                 |
| Layout         | Pages or Scroll. PDF and comics: Whole page or Fit width. Android adds volume keys                                                                                    |
| Status line    | Chapter, time left in the chapter, percent, clock (off at first)                                                                                                      |
| Keys           | Left, Right, Page Up, Page Down, Space, Shift+Space. Escape closes a sheet                                                                                            |
| Mouse or touch | Click or tap left, right or middle; swipe; select text to Define or Search. In Scroll mode the wheel, Up, Down and End also work: the browser's own scrolling does it |

Text, Theme and Layout act on the page at once, behind the sheet.

### In Settings only, out of reach while reading

- Text: weight, first line indent, paragraph space, word spacing, letter
  spacing, hyphenation.
- Pages: what taps do, page turn animation, what the status line shows.
- Android: keep the screen on.

### Where the PC falls short

- **It is the phone layout, stretched.** The same four buttons sit at the
  bottom centre. With the bars shown they cover 186 of 900 px, text included.
- **Options hide the page.** The Text sheet is a 576x672 px box in the middle of
  a dimmed page, so you cannot judge the change you make. Contents closes after
  each jump.
- **No choice of columns.** A wide window gets two by itself. The only way to one
  column is to raise Column width past the window, which nobody would guess.
- **The mouse wheel does nothing in Pages mode.** In Scroll mode it stops at the
  end of a chapter; only a click or a key goes on.
- **No full screen, no size keys (Ctrl and +), no list of keys.** Up, Down, Home
  and End do nothing in Pages mode.
- **PDF and comics always show two pages** in a wide window. Fit width fits the
  pair, not one page. There is no zoom.
- **Dark themes leave PDF pages white.** Only the edge around them turns dark.
  The phone has this too.

## What others do

From `docs/COMPETITORS.md` unless linked.

- **Readest**, the closest rival: columns, four margins, custom themes, custom
  keys, tap options, brightness by swipe. Users still ask it for PDF margin crop
  and book settings inside the reader.
- **Moon+ and ReadEra** (phone): brightness by edge swipe. ReadEra also has two
  pages in landscape. Moon+ has five auto-scroll modes and chosen buttons.
- **Mihon** (comics): right-to-left, long strip, six fit types.
- **calibre's viewer** (PC): F11 for full screen, Ctrl with + or - or the wheel
  for text size, Ctrl+0 to reset
  ([manual](https://manual.calibre-ebook.com/viewer.html)).
- **SumatraPDF** (PC): Ctrl+wheel to zoom, and separate choices for one page or
  two ([docs](https://www.sumatrapdfreader.org/docs/Scrolling-and-zooming)).
- PDF reading is pain 6 of 10 there, and "controls hard to find" is pain 8.

The two PC sources were read as search summaries, not page by page.

## Proposed options

Size: S is a short session, M is a full one.

| Option                                                             | Where        | Size | Books       | Release |
| ------------------------------------------------------------------ | ------------ | ---- | ----------- | ------- |
| All text options in the Text sheet, the rare ones under More       | Both         | S    | EPUB (1)    | A       |
| Taps, animation, status line and keep awake in Layout, under More  | Both         | S    | All         | A       |
| Columns: Auto, One, Two                                            | PC, wide (2) | S    | EPUB (1)    | A       |
| Dark pages                                                         | Both         | S    | PDF         | A       |
| Side panel that stays open beside the page                         | PC           | M    | All         | B       |
| Buttons in the top bar, thin slider below                          | PC           | S    | All         | B       |
| Full screen: a button and F11                                      | PC           | S    | All         | C       |
| Wheel turns pages; in Scroll mode it runs on into the next chapter | PC           | S    | All         | C       |
| More keys, and a list of them on `?`                               | PC           | S    | All         | C       |
| Go back after a jump (Alt+Left)                                    | PC           | S    | All         | C       |
| Zoom: Ctrl+wheel and buttons on PC, pinch on the phone             | Both         | M    | PDF, comics | D       |
| One page or two                                                    | PC, wide (2) | S    | PDF, comics | D       |
| Right to left                                                      | Both         | S    | Comics      | E       |
| Settings for this book only                                        | Both         | M    | All         | E       |
| Brightness slider in Theme                                         | Phone        | S    | All         | F       |
| Brightness by sliding a finger up the left edge, off at first      | Phone        | S    | All         | F       |

(1) Also MOBI, AZW3 and FB2: every book whose text reflows. (2) Also a tablet, or
a phone held sideways if it is wide enough.

**The keys.** New: Up and Down turn pages in Pages mode; Home and End go to the
start and end of the chapter, with Ctrl of the book; Ctrl with +, - or the wheel
changes text size (or zoom in a PDF), Ctrl+0 resets it; F11 full screen; C, T
and L open Contents, Text and Layout; `?` lists all keys. Ctrl+F and Ctrl+D
belong to search and bookmarks. Escape closes the panel, then leaves full
screen. It never closes the book.

### Already there, so not proposed again

Paragraph space, indent, letter and word spacing, weight, page width, volume
keys, three tap layouts and the status line choices exist. Release A only makes
them reachable. The system theme, orientation lock and 300% size are in 0.5.8.

### Left out, and why

- **Auto-scroll:** a mode with its own speed controls, and few readers have it.
- **Custom colours:** five themes, soon two that follow the system. Every custom
  colour must also work for bars, sheets and later highlights.
- **Custom tap areas:** three layouts cover the common wishes.
- **A right-click menu:** selecting text already opens a bar, and highlights will
  add to it. Look again after highlights.
- **Hover to show the bars:** they would jump out by accident.
- **PDF margin crop:** wanted, but finding margins is L on its own. Zoom comes
  first.

## Layout

### PC: 1000 px and wider

```
+----------------------------------------------------------------------+
| <  Emma               [Contents][Text][Theme][Layout] | [Full][Q][B] |
|    Chapter 4                                                         |
+-----------------------------------------------+----------------------+
|                                               | Text               x |
|   text text text        text text text        |                      |
|   text text text        text text text        | Font   [Garamond v]  |
|   text text text        text text text        | Size   ---o--- 100%  |
|   text text text        text text text        | Lines  T [Normal] L  |
|   text text text        text text text        | Margin --o----   6%  |
|   text text text        text text text        | Columns [Auto] 1  2  |
|                                               |                      |
|                                               | > More               |
+-----------------------------------------------+----------------------+
| 34% -----------o---------------------------------------------------- |
+----------------------------------------------------------------------+
[Q] search  [B] bookmark: both stay where their own design puts them
```

- One panel at a time, about 360 px wide. The page gets narrower instead of
  being covered, and nothing is dimmed.
- Page clicks and keys keep working. The panel stays until x, Escape or its
  button.
- The panel stays when the bars hide. With no panel and no bars, the page is as
  quiet as today.
- A jump from Contents leaves the panel open. Bookmarks show there as their
  second tab. Search results can use the same panel.
- Narrower windows keep the phone layout.

### Phone

```
+------------------------------+    +------------------------------+
| <  Emma            [Q]  [B]  |    |            ----              |
|    Chapter 4                 |    | Text                         |
+------------------------------+    | Font    [Aa][Aa][Aa][Aa]     |
|                              |    | Size    ----o------   100%   |
|       (page of text)         |    | Lines   Tight [Normal] Loose |
|                              |    | Margins ---o-------     6%   |
+------------------------------+    | Align   Left [Justified]     |
| 34% ----o------------------- |    |                              |
| Contents  Text  Theme Layout |    | > More: weight, indent, ...  |
+------------------------------+    +------------------------------+
```

The bars do not change. Each sheet keeps its common options and gains one closed
**More** row at the end. In a PDF or comic, Layout is still called Page fit.

## Releases

Each is one session. The main chat gives out version numbers. None changes the
database. All paths are under `src/` unless shown in full.

**A. Every option in the book, dark PDF pages** (M). Any time after 0.5.8.
Move the More controls out of `settings/ReadingCategories.tsx` into one file that
the sheets and Settings share. Add `columns` and dark PDF pages to the settings.
Files: `reader/ui/TextControls.tsx`, `reader/ui/ReaderSheets.tsx`,
`reader/settings/settings.ts`, `reader/engine/layout.ts`,
`reader/ui/ReaderScreen.css`, `settings/ReadingCategories.tsx`,
`settings/Section.tsx`.
Sync: none. Both stay on the device, like margins.
Watch for: dark pages turn the colours of photos over too, so it is a switch,
off at first.

**B. PC layout** (M). After 0.5.11, which adds the top icons and splits
`ReaderScreen.tsx`.
Files: `reader/ui/ReaderBars.tsx`, `reader/ui/ReaderPanels.tsx`,
`reader/ui/ReaderScreen.tsx` and `.css`, `reader/ui/ContentsSheet.tsx`
(it was `TocSheet.tsx` before 0.5.10),
`ui/Sheet.tsx`, and a new side panel file.
Watch for: opening the panel lays the text out again. The reading place must not
move, and a layout change must not be saved as a page turn.

**C. Keys, wheel and full screen** (M). After B, or before it if keys matter more
to the user.
Files: `reader/engine/taps.ts`, the new `useReaderInput.ts` from the bookmarks
work, `reader/ui/ReaderBars.tsx`, a new key list sheet, and
`src-tauri/capabilities/desktop.json`: full screen needs the
`core:window:allow-set-fullscreen` permission, which is not on by default
([Tauri](https://v2.tauri.app/reference/acl/core-permissions/)).
Watch for: a touchpad sends many small wheel events for one move. Add them up,
and allow one turn at a time.

**D. PDF and comic zoom, one page or two** (M).
Files: `reader/engine/layout.ts`, `reader/engine/fxlSwipe.ts`,
`reader/ui/ReaderSheets.tsx`, `reader/ui/ReaderView.tsx`,
`reader/settings/settings.ts`, `scripts/lib/foliatePatches.ts` (repo root).
Watch for: foliate-js accepts a zoom number, but at 250% the left 817 px of the
page could not be scrolled to (tried 2026-12-24). It needs a small patch first.
One page or two is read when a book opens, so changing it reopens the book at the
same page.
Sync: none. Zoom and page count stay on the device.

**E. This book only, right to left** (M).
Layout gets a switch, "Only for this book". While it is on, size, margins,
columns, flow, fit, zoom and page count are kept for that book. "Use my usual
settings" clears them. Right to left is always per book.
Files: a new `reader/settings/bookSettings.ts`, `reader/ui/ReaderScreen.tsx`,
`reader/ui/ReaderSheets.tsx`, `reader/ui/readerStyle.ts`,
`reader/ui/ReaderView.tsx`.
Storage: `localStorage` by book hash, on this device. No database change, no
sync.

**F. Brightness on the phone** (S to M).
Files: `src-tauri/plugins/library/` (`LibraryPlugin.kt`, `models.rs`),
`ui/readerMode.ts`, `reader/ui/ReaderSheets.tsx`, `reader/settings/settings.ts`,
`reader/engine/taps.ts`.
It dims only while a book is open, and "System" gives control back. Per device,
no sync.
Watch for: the edge swipe must not fight Android's Back gesture or page swipes.
Check on a real phone.

## Checks for every release

Test-first for settings, keys and layout values. Then the browser at 390, 1000
and 1440 px with an EPUB, a PDF and a comic. Then one Windows test build for B
and C, and the emulator for A, D and F.

Not known yet, to check in the build: whether Windows keeps any of these keys for
itself in the app (assumed not), and how pinch behaves in Android's web view.
