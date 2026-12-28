# Favourites, tier lists, and sharing them without a server

Status: approved by the user on 2026-12-27, decisions 1 to 8 as recommended.
Decision 9: they approve each privacy text before the release that needs it.
Release 1's was approved on 2026-12-28, the later ones are open. Nothing is
built. Written against 0.5.14, schema 15.

The user, 2026-12-26: "Should we plan public profiles for Readmax where users
can display their favs and tier list in community mode?" Agreed the same day:
favourites, tier lists and sharing without a server first, public profiles
later.

**In short.** Mark a book with a heart. Rank books in rows S, A, B, C and D.
Share either one as a picture, or as a link that carries the whole list inside
itself. No server, no cost, and the developer receives nothing.

**V** means verified on 2026-12-26 (the end says how). **A** means assumed.

## The decisions

The user approved 1 to 8 on 2026-12-27. 9 is asked before each release.

| #   | Question                                      | Recommended                                                                                                                      |
| --- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Where do favourites and tier lists live?      | **Two rows in the side menu**, under All books. Favourites appears with your first favourite. Tier lists is always there         |
| 2   | One tier list or several?                     | **Several, each with a name**, like "Fantasy" or "Read in 2026"                                                                  |
| 3   | Which books are in a list?                    | **Only the ones you add.** They start under Not ranked. The other choice, the whole library in every list, is too much to scroll |
| 4   | What can you change about the rows?           | **Name and colour.** Always five rows at first. Adding or removing rows can come later without a data change                     |
| 5   | A ranked book leaves the library. What then?  | **It stays in the list**, greyed, with its title and author. Your opinion outlives the file                                      |
| 6   | Covers on the page a link opens?              | **Drawn covers with the title, no real ones.** Real covers would need another website, which would then see the visitor          |
| 7   | How many books in a link?                     | **Up to 100.** Up to about 50 also fits in one Discord message                                                                   |
| 8   | A small "Made with Readmax" line in pictures? | **Yes**, at the bottom                                                                                                           |
| 9   | The privacy text below?                       | Approve it when each release is ready                                                                                            |

## 1. Favourites

**Marking.** Two ways, the same as for To read and Finished:

- More info: a heart button beside the title.
- Select one or more books, then the ... menu: "Add to favourites" or "Remove
  from favourites". The four buttons of the hold menu stay as they are.

**Where it shows.** A small heart at the top left of the cover. The percent
read and the To read or Finished mark keep the bottom right (V), so a book can
show both.

**Separate from the status.** A book can be Finished and a favourite. Opening
or finishing a book never changes its heart.

**Finding them.** The Favourites row opens a flat list of every favourite, the
ones inside groups too. Search, Sort and Section by work there as in All
books. No hand order there at first: dropping a book on a book makes a group
today, which makes no sense in this list.

**Considered and dropped:** a third status (a finished book could not be a
favourite), and a hidden tag (it clashes with a tag the user typed).

## 2. Tier lists

```
Phone                              PC
+------------------------------+   +--------+-----------------------------------+
| =  Fantasy         [share] ..|   | All    |  Fantasy             [Share]  ... |
+------------------------------+   | Favour.+-----------------------------------+
| S | [#] [#] [#]              |   | Tier l.|  S | [##] [##] [##]               |
+---+--------------------------+   | Files  |  A | [##] [##] [##] [##] [##]     |
| A | [#] [#] [#] [#] [#]      |   | Intern.|  B | [##] [##]                    |
|   | [#]                      |   |        |  C |                              |
+---+--------------------------+   | places |  D | [##]                         |
| B | [#] [#]                  |   |        +-----------------------------------+
| C |                          |   |        |  Not ranked (4)      [Add books]  |
| D | [#]                      |   |        |  [##] [##] [##] [##]              |
+---+--------------------------+   +--------+-----------------------------------+
| Not ranked (4)   [Add books] |
| [#] [#] [#] [#]              |   Tap or click a book:
+------------------------------+   +-----------------------------------+
                                   | Dune                              |
                                   | [S] [A] [B] [C] [D]  [Not ranked] |
                                   | Earlier in the row  Later         |
                                   | Open book                         |
                                   | Remove from this list             |
                                   +-----------------------------------+
```

- **Tier lists page:** your lists by name, and "New list". One tap opens one.
- **Adding books:** "Add books" on the list, or select books in the library,
  then the ... menu: "Add to a tier list". They land in Not ranked.
- **Dragging:** the same feel as the library. A mouse drags at once. A finger
  holds for half a second, then drags. The page scrolls near its edges, and
  the Not ranked strip stays at the bottom of the phone screen.
- **Without dragging:** tap a book and pick a row. This also serves the
  keyboard and screen readers, so it ships first.
- **Rows:** tap a row's letter to rename it (up to 20 characters) or pick one
  of eight colours. The name always shows, so colour is never the only sign.
- **The ... menu of a list:** rename, delete. Delete asks first. The books
  stay in the library.
- **A book that left the library** shows greyed, with a drawn cover. Tapping it
  offers the rows and Remove, but not Open. When the book returns, it is
  normal again. A different file of the same book counts as another book.
- **Limits when adding:** 200 books in a list, 2,000 in all lists together.
  Sync notes sit in a small browser store, where 1,000 ranked books take about
  190 KB per copy (V).

**Reusing the drag code.** `drag.ts` already holds the timing rules (press,
hold, lift, drop). It is reused unchanged. The moving cover, the edge scroll
and the pointer events sit inside `useBookDrag.ts`, mixed with groups. They
move to a shared `dragSession.ts` that both pages use. The library must behave
as before; its drag is checked again on the phone emulator and on Windows.

The library redesign stays on hold. This adds pages beside the library and
does not change how groups, places or hand order work.

## 3. Sharing

Share, on a tier list or on Favourites, opens one sheet with a preview. Not
ranked books and empty rows are left out. Favourites share as one row.

```
+----------------------------------+
| Share "Fantasy"                  |
| [ preview of the picture ]       |
| Picture:  [Share]  [Save]        |   PC: [Copy]  [Save as]
| Link:     [Share]  [Copy]        |   PC: [Copy]
| The link holds the list's name,  |
| its rows, and 24 titles and      |
| authors.  See them               |
| Anyone with it can read them.    |
| You cannot change it or take it  |
| back.                            |
+----------------------------------+
```

### A picture

- Made on the device, with the covers you see in Readmax. Covers are kept 360
  px wide (V), so they stay sharp. A book without a cover gets its drawn one.
- 1080 px wide. Eight covers in a line. A row with more books gets more lines.
- At most 12 lines, about 1080 x 2160 px. A longer list becomes several
  pictures, "1 of 3" and so on, each repeating the row names. One very tall
  picture would be shrunk by chat apps until nobody can read it (A).
- The phone hands it to the share sheet, or saves it where you pick. The PC
  copies it or saves it. Nothing is uploaded by Readmax.

### A link

`https://readmax.shiroorkar.com/list/#1.<the list, packed>`

Browsers do not send the part after `#` to the server (V, RFC 9110). The page
unpacks it on the visitor's own device. There is no copy anywhere else.

**How long it gets** (V, 100 real titles, average 33 characters for title and
author together, packed with deflate and base64url):

| Books | Link length      | Same with Chinese titles |
| ----- | ---------------- | ------------------------ |
| 10    | 440 characters   | not measured             |
| 25    | 990 characters   | 1,150 characters         |
| 50    | 1,500 characters | 2,040 characters         |
| 100   | 2,650 characters | 3,790 characters         |

The limit is 100 books and 8,000 characters. Discord cuts off at 2,000 per
message without a paid plan, so above that the sheet says "Too long for some
chat apps. A picture always works." Over the limit, only the picture is
offered. Limits of other chat apps are unknown.

**What is in it:** the list's name, row names and colours, and per book the
title, author and row. **Not in it:** files, file names, book fingerprints,
reading places, status, email or device. One catch: a book you renamed shares
your title, and a book with no title of its own shares its file name. "See
them" shows every line before you share.

**What to be plain about:**

- Anyone who has the link can read the list, and pass it on.
- It cannot be changed or taken back. A changed list needs a new link.
- The chat app that carries the link sees all of it. So does the browser
  history of whoever opens it.
- GitHub hosts the page, so it sees the visitor's IP address, but not the list.
- Old links must keep working, so the page can never drop format 1.

**Covers there** are drawn: a colour and the title, as Readmax does for books
without a cover. The page contacts no other site. A "Look up covers" button
through Open Library could come later, only when tapped. It would send the
titles there and would sometimes find the wrong cover.

**Guarding the page.** Anyone can write a link by hand, so its contents are
untrusted. The page also shares its address with the web reader, which keeps
people's books in the browser, so a script in a link must never run.

- All text goes in as plain text, never as HTML. Web addresses are not made
  clickable. Colours are a number from 1 to 8, not free text.
- A security policy in the page allows only its own script and style: no
  pictures, no network, no forms, no other sites.
- Hard limits before showing anything: 8,000 characters packed, 128 KB
  unpacked, 100 books, 8 rows, 120 characters a title, 80 an author. Unpacking
  stops at the limit: 50 MB of one letter packs into 49 KB (V), so size must be
  checked while unpacking.
- Invisible and text-reversing characters are removed.
- A damaged link shows "This link is incomplete or damaged", never half a list.
- A line at the top: "Someone made this list and put it in the link. Readmax
  has not checked it." Someone can still write rude text or a scam into a
  title. Nobody can delete such a link, because nothing is stored.
- The page saves nothing and asks search engines not to list it.

**Considered and dropped:** storing lists on a free server and sharing a short
link (needs a server that holds users' data), and sharing a file (the other
person would need Readmax).

## 4. Data and sync

**Storage.** In the library database, so a later backup includes it. Two
schema steps, one per release; the main chat assigns the numbers.

```
Release 1   books        + favourite (0 or 1)
Release 2   tier_lists   id, name, rows (names and colours), created_at
            tier_books   list id, book hash, row or none, spot in the row,
                         title, author
```

`tier_books` does not point at `books`, as with bookmarks: deleting a book
must not remove it from a list. The title and author are saved when the book
is added or moved. While the book is in the library, its live title shows.

**Sync.** Reuse the way To read and Finished sync today: one entry per thing
in `settings-<device>.json`, each with its own time. The newest change wins.

| Entry                   | Holds                    | Two devices at once                                   |
| ----------------------- | ------------------------ | ----------------------------------------------------- |
| `favourite.<book>`      | yes                      | The newest change wins                                |
| `tierList.<id>`         | name, rows               | Rename on one, recolour on the other: the newer one   |
| `tierBook.<id>\|<book>` | row, spot, title, author | Different books moved on each device: both moves stay |

Moving a book writes only its own entry, because its spot is a number between
its neighbours'. When the numbers get too close, that row is renumbered.

**Why not the way places sync?** There, the newest copy of the whole place
wins, so ranking books on the phone and the PC on the same day would lose one
side. It also needs a new kind of Drive file, which older versions leave
behind when they move accounts.

**The cases that can go wrong:**

- **An older Readmax on another device** does not show favourites or lists, but
  passes them on unchanged, and they appear after it updates. V: ran today's
  `registers.ts` with entries it does not know. They stayed, and an update did
  not count them as deleted.
- **Going back to an older version on the same device** does not work after a
  schema step. That is already so today; a copy of the old database is kept.
- **Moving accounts:** nothing new. The settings file already moves, without
  its deletes (V, read in `switchAccount.ts`). The three sign-in choices need
  tests, because a list entry belongs to both a list and a book.
- **A lost library database:** the new entries must be added to
  `isOrganizationKey` in `organization.ts`. Then missing favourites and lists
  come back from sync instead of being deleted everywhere. Tests come first,
  in `lostLibrary.test.ts`.
- **A book not on this device:** its heart waits until the book arrives. Its
  place in a tier list shows at once, greyed. So `organizationKnown` must
  treat `tierBook` entries differently from the other book entries.
- **A book you delete:** its heart goes with it, as its To read mark does. It
  comes back with the book if you sync. The tier list keeps it.
- **Known limit:** one device deletes a list while another, offline, renames
  it later. The list comes back without its books. Groups behave this way too.

**Privacy page text**, for the user to approve before each release:

- Release 1, **approved by the user on 2026-12-28** ("Add it"). Use exactly
  this sentence:
  "Readmax also syncs how you set up your library: your reading and display
  settings, groups, places, tags, book titles you changed, book order, To read
  and Finished marks, favourites, duplicates you chose to keep, and the
  catalogs and sites you added, with their full addresses."
  The "Last updated" date changes too. Both go live with release 1, not
  before: a push of `site/` to main publishes the page. If favourites end up
  storing or syncing anything this sentence does not cover, stop and ask.
- Release 2a, not approved yet. In "Readmax also syncs how you set up your library", add
  after "To read and Finished marks": "favourites, tier lists (their names and
  rows, and the title and author of each book in them)". "Favourites" is there
  from release 1.
- Release 4. A new point under Other connections: "Sharing a list: a picture
  or a link is made on your device only when you ask, and goes only where you
  send it. A link contains the list itself: its name, its rows, and the titles
  and authors in it. Anyone with the link can read it, and it cannot be taken
  back. The page it opens does not send the list to the developer or to anyone
  else. GitHub hosts that page and sees the visitor's IP address, as with any
  web page."
- If the picture ships before the link, release 3 needs only the first
  sentence, with "picture" alone.

## 5. Public profiles, later

Not designed here. A short entry is in [PENDING.md](../../PENDING.md), under
"Requested 2026-12-26: favourites, tier lists, public profiles".

## 6. Releases

Each is one session. Line counts are estimates, tests included (A). Their
place among highlights, backup and the other pending work is not decided here.

| #   | Release                                      | Size                         | Mostly these files                                                                                                                                                                                                                                                                      |
| --- | -------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Favourites**, synced                       | Small, about 500 lines       | `store/mod.rs`, `store/books.rs`, `store/sync_library.rs`, `books/commands.rs`, `books/models.rs`; `books.ts`, `library.ts`, `query.ts`, `organization.ts`, `BookGrid.tsx`, `BookDetails.tsx`, `SelectionBar.tsx`, `Sidebar.tsx`, `useLibraryView.ts`; `web/backend.ts`, `privacy.html` |
| 2a  | **Tier lists**: lists, tap to rank, sync     | Medium to large, about 1,200 | New `store/tiers.rs`, new `src/tiers/`; `store/mod.rs`, `store/sync_library.rs`, `organization.ts`, `query.ts`, `LibraryPage.tsx`, `SelectionBar.tsx`, `Sidebar.tsx`, `privacy.html`                                                                                                    |
| 2b  | **Dragging**, row names and colours          | Medium, about 600            | `useBookDrag.ts` split into `dragSession.ts`, `src/tiers/`, `drag.css`                                                                                                                                                                                                                  |
| 3   | **Share a picture**                          | Medium, about 600            | New `src/tiers/picture.ts` and `ShareSheet.tsx`; the library plugin (`LibraryPlugin.kt` and its Rust side); a save command for Windows; `privacy.html`                                                                                                                                  |
| 4   | **Share a link**, and the page that shows it | Medium, about 700            | New `src/tiers/link.ts`, shared by app and page, and `src/list/`; `vite.config.ts`, `scripts/lib/webCsp.ts`, a build check, `pages.yml`, `SECURITY.md`, `privacy.html`                                                                                                                  |

In the order 1, 2a, 2b, 3, 4. Release 1 is useful alone. 2b can swap with 3.
Release 3 also gives Favourites its Share button.

**Check first in each:**

- 1 and 2a: an update from the released version keeps every row; two devices on
  the fake Drive with an older version between them.
- 2b: the library's own drag, on the emulator and on Windows, before and after.
- 3: that a cover can be drawn into a picture and read out again on Android.
  Tauri sends the header this needs (V, read in tauri 2.13.0), but it was not
  run (A). If it fails, Rust hands the cover's bytes to the page.
- 4: a set of hostile links as tests, and the built page in Chrome, Firefox and
  Safari.

**What release 1 left for 2a:**

- 2a needs a schema number from the main chat, and the user's approval of its
  privacy sentence. It comes after the full web library.
- The whole path of one synced entry, to copy: `favourite.<hash>` in
  `organization.ts`, `favourites` in `store/sync_library.rs`, and `touches` in
  `useLibrary.ts`, which reloads the page after a sync.
- `src/sync/favourites.test.ts` holds the devices to copy for the tests: an
  older version that later updates, and the three join choices. Take the new
  prefix out of `isOrganizationKey` once and see `lostLibrary.test.ts` fail.
- `store/mod.rs`: `fill_library` and `dump` compare every row before and after
  a schema step. A step that changes a table breaks an older step's test that
  opens the file with `Store::open`: stop that one with `migrate_to`.
- The Favourites page is a `View` kind and a row in `Sidebar.tsx`. Its Share
  button comes with release 3.

No release touches `src/settings`. Release 4's page goes live when pushed to
main, so its privacy text must be approved before the push.

## How the V claims were checked

- Read in the code: `status.ts`, `organization.ts`, `registers.ts`,
  `settingsSync.ts`, `switchAccount.ts`, `join.ts`, `places.ts`, `drag.ts`,
  `useBookDrag.ts`, `library.css`, `covers.rs`, `store/mod.rs`.
- Run in Node on 2026-12-26, in a throwaway script: link lengths, the 50 MB
  test, 1,000 ranked books as sync entries (187,001 characters), and today's
  `registers.ts` with unknown entries. The Chinese titles were random
  characters, 8 for a title and 4 for an author, so real ones are a little
  shorter.
- The part after `#`: [RFC 9110, section 7.1](https://www.rfc-editor.org/rfc/rfc9110.txt).
- Discord's 2,000 characters: [its help forum](https://support.discord.com/hc/en-us/community/posts/360031093812?page=7)
  and a third-party page, not its official documentation.
- Unpacking needs no library: Chrome from 103, Firefox from 113, Safari from
  16.4 ([MDN's data](https://github.com/mdn/browser-compat-data/blob/main/api/DecompressionStream.json)).
  103 is also the oldest WebView Readmax opens in.
- A page's own security policy tag cannot stop other sites from framing it
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)).
  That matters little here: the page has no buttons that do anything.
- Android's share sheet needs a small native command, because the WebView has
  no web one ([MDN's data](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json)).
  Readmax already hands a file to another app this way for its updates
  (`ApkUpdater.kt`).
