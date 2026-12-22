# One Internet page: Websites and Catalogs

Status: waiting for approval (2026-12-22).

## What the user asked

"merge catalogue into internet with navigation for each". Catalog and
Internet become one page, Internet, with a switch at the top. The side menu
loses its Catalog entry.

## The page

Phone, each part:

```
 =  Internet                      =  Internet
 [ Websites |  Catalogs  ]        [  Websites  | Catalogs ]

 +----------------------------+   +----------------------------+
 | Standard Ebooks        ... |   | Project Gutenberg      ... |
 | standardebooks.org         |   | www.gutenberg.org          |
 +----------------------------+   +----------------------------+
 | wiki.example.org       ... |   | My PC                  ... |
 +----------------------------+   | 192.168.1.20:41751         |
 | +  Add a website           |   +----------------------------+
 +----------------------------+   | +  Add a catalog           |
                                  +----------------------------+
 Saves to Books. Change it in     | +  Pair with a PC          |
 Settings, Folders.               +----------------------------+

                                  Saves to Books. Change it in
                                  Settings, Folders.
```

PC: the same, beside the side menu. The switch is as wide as its two
labels, and the list keeps today's width (46rem).

```
 Readmax        | Internet
  All books     | [ Websites | Catalogs ]
  My files      |
 (Internet)     | +------------------------------------------+
  -----------   | | Project Gutenberg                    ... |
  + Add a place | | www.gutenberg.org                        |
                | +------------------------------------------+
                | | +  Add a catalog                         |
                | +------------------------------------------+
                | Saves to C:\Books. Change it in Settings, Folders.
```

An open site or feed takes the whole page, and the switch hides:

```
 =  Internet                      =  Internet
 X  <  Standard Ebooks   R  ->    <  ( Search this catalog    )
       standardebooks.org         Popular
 +----------------------------+   [cover] Alice's Adventures...
 |  the site                  |           Lewis Carroll  (EPUB)
```

## Choices

1. **The switch** is the two-button row that Settings and the reader sheets
   already use. Websites comes first.
2. **The part open last** is remembered on this device, in localStorage. It
   does not sync. The first time, Internet opens on Websites if any site is
   saved, else on Catalogs, which is never empty at the start.
3. **Adding moves into a sheet**, opened by a row at the end of the list. The
   form no longer fills half the page. Pair with a PC (Android only) gets a
   row and a sheet of its own.
4. **"..." replaces the x** on each row and opens Rename and Remove. One
   stray tap no longer removes a site.
5. **Rename is new.** Neither list has it today: a name can only be given
   when adding. Project Gutenberg and the Internet Archive can be removed but
   not renamed, because the synced data has no place for a name of theirs.
6. **The + button (Add books) is hidden** on both parts. On Catalog today it
   covers the pairing form. The Add books sheet keeps its Catalog row, now
   called Catalogs, and it opens that part.

## Back on Android

- In a feed: one page up, then the list of catalogs.
- In a site: one page back, then the list of websites.
- On either list: leaves Internet for All books. It does not step through
  the switch.

Assumed, from reading `useBackLayer.ts`: when the user returns to Internet
with a site still open, a release build puts the page's own Back above the
site's, so Back leaves at once. The browser check did not show it, because
React's StrictMode runs new effects twice in development. A test without
StrictMode settles it, and the fix is part of this work if it is real.

## What stays

- An open site stays loaded while the user is elsewhere, the other part
  included. A feed starts again from the list, as today.
- Search, More, downloads, the save folder and "Show Project Gutenberg
  again" work as now.
- **Synced data does not change.** Sites keep `site.<id>` and catalogs
  `catalog.added.<id>` and `catalog.hidden.<id>`. A rename writes the same
  entry with a new title, which older versions already read.

## Fixed on the way

- A site saved without a name shows its host twice. It shows once.
- "Saves to ..." is under both lists and gone from feed pages, which
  repeated it on every page. With no folder yet, the feed still says so.
- On a PC the page title starts a few pixels right of the text below it.
  The two line up on this page.
- The two intro lines go. An empty Websites list says "Add a site you get
  books from. It opens inside Readmax." The Add a catalog sheet explains
  OPDS, Calibre, Kavita and Komga.
- Share my library says "open Internet, Catalogs" instead of "open Catalog".

## Approaches

1. **One page with a switch (recommended).** One menu entry, both parts one
   tap apart, and each keeps its own code for sites and feeds.
2. **One mixed list** of sites and catalogs. No switch, but a row would not
   say whether it opens a web page or a book list, and the user asked for
   navigation for each.
3. **Two headings on one page.** No switch either, but Catalogs sinks below
   a long list of sites on a phone.

## Building it

- `View` drops `catalogs`; `internet` takes an optional part. The part shown
  lives in `src/internet/part.ts`.
- One `LinkList` component draws both lists, their menu and their sheets, in
  place of `SourceList` and `SiteList`.
- `renameSite` and `renameSource` join `sites.ts` and `sources.ts`.
- `Sidebar.tsx` loses one line.

## Checks

Unit tests first: the remembered part, rename and its synced entry, one host
line, no Catalog in the menu, Back order without StrictMode. Then the
browser at phone and PC width, and a debug APK with its own id and no Google
account on the emulator, with real Back presses in a site and a feed.
