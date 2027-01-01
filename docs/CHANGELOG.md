# Changelog

## Unreleased

## 0.5.21 (2027-01-01)

- Tier lists: drag a book to another row, to a place inside its row, or to and from Not ranked. With a mouse, just drag. With a finger, hold the book for half a second first. A line shows where the book will go.
- On a phone, Not ranked stays at the bottom of the screen while you drag. The page scrolls when you hold a book near the top or the bottom.
- Escape puts a book back where it was. Tapping a book to pick its row works as before, also with a keyboard.
- Tap a row's letter to give the row your own name, up to 20 characters, or one of eight colours. Names and colours sync with the list.
- If two devices change rows of the same list before they sync, the newest change decides all row names and colours of that list. Ranked books are not affected.

## 0.5.20 (2026-12-31)

- Tier lists: rank your books in rows from S to D. Open Tier lists in the side menu, make a list and add books to it. You can have several lists.
- Tap a book in a list to pick its row, move it earlier or later in the row, open it, or take it out of the list. No dragging yet.
- Books you select in the library can go to a list too: the ... menu at the top, Add to a tier list.
- A book that leaves the library stays in its lists, greyed, with its title. Add the book again and it is itself again, in the same row.
- Tier lists sync between your devices, newest change per book first, so books ranked on two devices both stay ranked. A device on an older Readmax ignores them and passes them on.
- They work in the browser version too, without sync, like the rest of the library there.
- A list holds up to 200 books, and all lists together 2,000.

## 0.5.19 (2026-12-31)

- Readmax in a browser (readmax.shiroorkar.com/app/) now has your whole library, not one book at a time: covers, groups, places, favourites, tags, search, reading settings and Library problems, as in the apps. Add books with the button or drop them on the page.
- The books you had open in the web version move into the library by themselves, with your place and bookmarks.
- Books in a browser stay in that browser. There is no sign-in, sync or offline use there yet, and clearing the browser's data for the site removes them.
- One browser tab at a time uses the library. A second one says so and can take over.
- Not tested: Safari, iPhones and real phones.

## 0.5.18 (2026-12-30)

- Settings > About links to the documentation and to the Readmax website. Both open in your browser.

## 0.5.17 (2026-12-29)

- Favourites: give a book a heart, beside its title in More info, or for several selected books in the ... menu at the top. The heart shows on the cover, next to the percent read or the mark.
- Favourites is a new page in the side menu, under All books. It lists every favourite, also the ones inside groups, and shows once you have one. Search, Sort and Section by work there; dragging does not yet.
- A heart is apart from the status: reading or finishing a book never changes it.
- Hearts sync between your devices, newest change per book first. A device on an older Readmax ignores them and passes them on.

## 0.5.16 (2026-12-28)

- Some books made from a PDF store every printed line as its own paragraph. At a larger text size each line wrapped and left a stub and a gap in mid-sentence. Readmax now finds such chapters and lets the lines of a paragraph flow together, at any text size. Verse, lists, headings and centred lines stay as they are, and so does every ordinary book. Reading places and bookmarks stay where they were.

## 0.5.15 (2026-12-27)

- Settings and Account have a new look. Cards are filled, buttons look like buttons, and anything that removes something is red. A row that opens has an arrow, and sits in the card it belongs to: Advanced, More, What to leave out, Older devices.
- Account > Devices is shorter: each device is one row that shows its sync direction. Open it to change the direction, rename it or remove it.
- Sync now is gone while sync is on, since Readmax then syncs by itself. It shows with sync off instead: it syncs once, and sync stays off. Books are part of it if they were on before.
- Account could keep showing "Failed to fetch" after the connection was back. Fixed.

## 0.5.14 (2026-12-26)

- Every reading option is now inside the open book. Text has a More row with weight, indent, paragraph, word and letter spacing, and hyphenation. Layout has one with taps, page turn animation and the status line. Before, these were only in Settings.
- On a wide window, or a phone held sideways, choose one or two columns, or Auto as before (Layout in a book, or Settings > Pages).
- PDF: "Dark PDF pages" turns white pages dark with the Dark and Black themes (Theme in a PDF, or Settings > Colours). It is off at first: photos look like negatives, and colours shift. Comics are never changed.
- Android: on a slow network, a book opened right after the start could wait 20 seconds or more, until the check for updates gave up. Fixed.

## 0.5.13 (2026-12-26)

- Search on selected text is now called Search Google, and it opens Google in a sheet over the book instead of a full browser. A tap on the book closes it, and you are where you were. On Android the sheet is half the screen and can be dragged to full height; on a wide screen it comes from the side. On Windows it has Back and Open in browser, and Esc closes it.

## 0.5.12 (2026-12-26)

- EPUBs open on older Android phones: Readmax now needs WebView 103 or newer, down from 117. An older WebView shows a message that says what to update, not a blank page.
- A PDF needs WebView 145 or newer. On an older one Readmax now says so, where it showed a raw error or stayed blank.
- Moving a book out of the Readmax folder in Google Drive no longer uploads it a second time. Readmax finds its books wherever you put them in Drive, and never trashes a copy you moved out.
- A book that leaves the library takes its cached cover with it, so covers no longer pile up on disk.

## 0.5.11 (2026-12-26)

- Search inside a book. The new icon at the top right (Ctrl+F on Windows) finds words in the whole book, by chapter, with the text around each match. Capitals and accents do not matter.
- Tap a match to go there: all matches on the page are marked, and a small bar steps to the next or previous one, or takes you back to where you were.
- It works in every format with text, PDF included. A scanned PDF says that it has no text to search; comics have no search icon.

## 0.5.10 (2026-12-26)

- Bookmarks. The new icon at the top right of a book bookmarks the page, and a second tap takes the bookmark away; on Windows Ctrl+D does the same. With the bars hidden, a bookmarked page shows a small ribbon.
- Contents has a second tab, Bookmarks: each with its chapter, how far in it is and its first words, in book order. Tap one to go there, or x to remove it, with Undo.
- Bookmarks work in every format and sync between your devices. Two devices that both add some keep them all. Joining another account deletes none, and a deleted book has its bookmarks again when it comes back.
- PDF: after the window changed size, selected text came out twice. Fixed.
- Scrolled text: the saved place could start a line late after a jump. Fixed.
- After a jump into another chapter, a book closed right away could open one page early the next time. Fixed.
- PDF and comics in portrait: jumping to the second page of a pair from Contents now updates the page number and your saved place.

## 0.5.9 (2026-12-25)

- Mark a book To read or Finished by hand, under Status in More info, or for several selected books in the ... menu at the top. Automatic goes back to the status from your progress. Your reading place never changes.
- Opening a To read book clears that mark. Finished stays until you change it, also when you read the book again.
- A marked book shows a small clock or check on its cover in place of the percent read, and Section by Status has a new To read section at the top.
- Marks sync between your devices, newest change per book first. A device on an older Readmax ignores them and passes them on.

## 0.5.8 (2026-12-25)

- Web version: scripts hidden in a book no longer run. Before, a book made for it could reach the other books and settings kept in that browser. The Windows and Android apps already blocked this.
- Book theme: choose "Like the system" to read in one theme while your device is in light mode and another in dark mode. It switches while a book is open. Your present theme stays until you choose this. The choice syncs, and each device follows its own mode.
- Android: hold the screen in portrait or landscape while reading (Layout in a book, or Settings > Pages). It lets go when you close the book, and each device keeps its own choice.
- Book text can now grow to 300% (before: 200%). In Scroll, a word too long for the screen now breaks onto the next line instead of being cut off. The preview in Settings > Text keeps its height, so the sliders stay in view.
- Sync: if a device loses its library file, your groups, tags and renamed titles are no longer deleted on your other devices. They come back on that device instead.

## 0.5.7 (2026-12-23)

- Windows: test builds of Readmax now have their own Google sign-in, library data and books folder, so testing can no longer touch your account, your Drive or your library. The installed app keeps its sign-in; you stay signed in.

## 0.5.6 (2026-12-22)

- Signing in to an account that already has a library now asks whose library to use: combine both, this device's, or the account's. It shows how many books each side has. Nothing syncs until you answer, and Cancel leaves everything as it was.
- Signing in or moving to another account no longer deletes anything, on this device or in the account. Before, a book deleted earlier under one account could be deleted in the other.
- Books left out by your choice stay where they are. Account lists them under Not synced, with a button to add them later.
- An empty account takes this device's library, and an empty device takes the account's. Readmax says which. Signing in to the same account again goes on where it stopped, with no question.
- Move to another account (before: Switch account) and Sign out are now two clear rows at the top of Account. After signing out, Account says that your books, reading places and settings are still on this device.

## 0.5.5 (2026-12-22)

- Account > Devices: choose for each device whether it syncs Both ways, Send only or Get only, from any device. This replaces the one Direction setting under Advanced. Your main device becomes Send only and the others Get only.
- Changing a direction never deletes anything by itself. Books deleted on a Get only device come back when you set it to Both ways, and books deleted elsewhere come back from a Send only device.
- With a mix of directions, a device on an older Readmax stops syncing and asks for an update.
- Android: books finish uploading to your Drive with Readmax closed, on Wi-Fi unless you allow mobile data for books, and not on a low battery. They continue after the phone restarts. For that, Readmax has one new permission, "run at startup"; Android does not ask you about it.
- Account names the device your books wait for, and why: "10 books are on your phone (Pixel 8). It uploads them on Wi-Fi with Readmax open." A phone on 0.5.5 no longer needs Readmax open. It also says when book sync is off there, Drive is almost full, or the last upload failed.
- Empty test entries, and books only on a device not seen for 30 days, no longer count as waiting. Nothing is deleted for it, and they count again when the device syncs.

## 0.5.4 (2026-12-22)

- Settings > Library problems lists what needs fixing in one place: files that could not be opened or imported, missing files, extra copies, and books that may be the same one twice. Each has its own buttons: Try again, Locate, Keep one copy, Keep both, Choose one or Remove. A count shows there and on Settings while there is something to fix. Duplicates and Missing files leave the side menu.
- A book you already have is no longer added twice, whichever way it comes in: Add books, drag and drop, My files, Catalog, Internet or Open with. Readmax compares the whole files, never the names, says that the book is already in your library, and offers to open it. A new download of such a book is dropped; your older file is never touched.
- Keep one copy asks which file to keep and compares the files in full before it deletes any. On Windows the others go to the Recycle Bin.
- Choose one, for two books that may be the same, keeps your place: the book you keep opens about where you last read, whichever of the two that was in.
- Downloading a book you once removed from the library adds it again.
- Sync keeps a second copy in Drive when its contents differ, instead of moving it to the trash.

## 0.5.3 (2026-12-22)

- Books sync again after you move or rename the Readmax folder in Google Drive. A device that signed in later did not find the moved folder and made a second one, so the two devices never saw each other's books. Readmax now finds the folder wherever it is, and every device uses the oldest one.
- With two Readmax folders, books in both are found and none uploads twice. Readmax leaves the second folder where it is. Moving or trashing a whole folder never deletes books from your devices.
- A book is deleted from your devices because of Google Drive only when Google says its copy is in the trash. Before, a copy that was only missing from Drive's list counted as deleted, so an empty list could have removed every book. Now a missing copy uploads again.
- Signing out affects only this device. It used to end Readmax's access to your Google account, which signed out your other devices and may have hidden your books in Drive from Readmax. To end the access everywhere, use the link to Google's permissions page shown after signing out.
- Account > Devices: remove a device with the X on its row. Readmax asks first.

## 0.5.2 (2026-12-22)

- Turning e-ink mode off no longer looks like a refresh. The page used to fade out and slide in again, and the book was laid out again. The black flash that clears ghosting still runs while e-ink mode is on.
- Icons, titles and rows line up on every screen: the menu button, search field and My files share one line for icons and one for text, the view button sits level with the search field, and sheet rows start under the sheet's title.
- Settings and Account cards, their rows and their headings start at the same distance from the edge, and one-line rows have the same height.
- The reader's Text and Theme sheets use the same type sizes as Settings, so a font's name no longer fills its box.

## 0.5.1 (2026-12-22)

- Catalog is now part of Internet: one page with a switch between Websites and Catalogs. Readmax remembers which one you had open.
- Rename a website or a catalog from the "..." menu on its row, where Remove is now too. Adding one, or pairing with a PC, opens in a sheet. Project Gutenberg and the Internet Archive keep their names.
- Android's Back button steps back inside an open site when you return to Internet, instead of leaving the page.

## 0.5.0 (2026-12-22)

- Customize, in the side menu, replaces Add a place. It lists your places: drag one by its handle to change the order, or tap it to rename it, choose its icon or delete it. Add a place is there too. The order and the icons sync.
- A group's tile no longer repeats its number of books under the name. Up to four books, every cover shows; past that, the tile says +4. Screen readers still get the full count.
- Choose your main folder in My files: open a folder's options (the dots, or hold the folder) and tap Set as main folder. It is no longer in Settings.

This release ends the Android milestone (M4). Since 0.4.0, Readmax gained:

- Android: folders and files through the system picker, an e-ink mode, page turns with the volume keys, and updates inside the app.
- Reading: a new look for the reader, your own fonts, word meanings offline, footnotes in a sheet, smoother page turns, swipes in PDFs and comics, and MOBI, AZW3 and FB2 books.
- Library: groups by drag and drop, places as your own sub-libraries, My files as a file manager, and Open with Readmax.
- Finding books: Catalog, the Internet tab, and Share my library from the PC to the phone.
- Sync through your own Google Drive: books, your place in each, settings, groups and places, with Switch account.
- Readmax on the web, to read a book in the browser.

## 0.4.52 (2026-12-22)

- Footnotes open in a sheet in more books: EPUB 3 endnotes and rearnotes, and older books whose note sits in an aside, a notes list or a short paragraph that links back. Go to note opens the note where the book keeps it. Footnotes the book prints inside the chapter are hidden, as they open on a tap.

## 0.4.51 (2026-12-22)

- Account > Switch account moves your library to another Google account. Readmax finishes syncing, lets you pick the account, then sends your books, places in books, settings, groups, tags and places there. Books are matched, so none is copied twice. If the other account already has a Readmax library, Readmax asks before merging; Cancel leaves everything as it was. The old account's Drive is not deleted, so you can switch back. Readmax keeps its permission there; remove it at myaccount.google.com/permissions if you like.
- Devices still on the old account say "Your library moved to ..." in the library and on the Account page, with a button there to switch them too.
- Windows sign-in always shows Google's account list, so you can pick a different account. On Android, signing in again after Sign out shows the phone's account list.

## 0.4.50 (2026-12-22)

- Add books picks one or several files at once.
- Inside a group, + offers From your library, to put books you already have in it.
- Drag to order books and groups inside a place, or drop a book on another to group them there. The order syncs with the place.

## 0.4.49 (2026-12-22)

- Swipe to turn PDF and comic pages, as in other books. The page follows your finger when page turn animation is on.
- Page turns in long chapters end sooner: Readmax no longer measures the whole chapter after each turn to find where you are.
- The first-launch folder sheet on Android says what to do with books loose in Download: move them into a folder inside it, then choose that folder. Android does not let apps use Download itself.

## 0.4.48 (2026-12-22)

- Readmax opens Kindle books without DRM (MOBI, AZW, AZW3) and FictionBook books (FB2, and FBZ, a zipped FB2). Folder scans, Add books, drag and drop, My files and book sync take them, with their title, author and cover. Open with Readmax, and Share on Android, take them too. A Kindle book locked with DRM shows a message that says so instead of an empty page.

## 0.4.47 (2026-12-22)

- This release also carries the 0.4.46 changes below, which were never published on their own.
- Open with Readmax. On Windows, right-click a book in File Explorer and choose Open with, Readmax; your default app for each book type stays as it is. On Android, tap a book in Files or a download, or share it from Telegram, Gmail and other apps. The book opens straight in the reader, and Add to library keeps a copy in your main folder.

## 0.4.46 (2026-12-21)

- Every Settings and Account page has the same look: rounded cards with thin dividers, one row height, one heading style, and a readable column on a PC.
- Font chips and colour swatches in Settings are readable in dark themes. Before, their labels drew near black on the dark card.
- Account > Sync is shorter: one Sync switch with a status line, such as "Synced 2 min ago - 312 books, 1.2 GB in Drive". Advanced holds Books and Direction. When books are off, it says "Books are not synced on this device."
- The Progress and settings switch is gone. Sync on turns on both parts, as before.
- Account lists your devices by name, such as "Pixel 7, Android", with when each was last seen. Tap one to rename it or remove its sync files. Devices not seen for 30 days sit under Older devices. The Direction list uses the same names.

## 0.4.45 (2026-12-21)

- Places keep their own groups. Remove inside a place takes a book or group out of that place only; it never deletes the book. Grouping, renaming or deleting groups in All books no longer changes a place, and the same actions inside a place no longer change All books.

## 0.4.44 (2026-12-21)

- Library covers show how far you have read, as a percent, on books you started. Turn it off in the library's view sheet (the sort button), under Show percent read. The choice syncs.
- A group with more than four books shows three covers and "+N" for the rest, like tab groups in a browser.
- Turning e-ink on or off no longer changes your theme. Before, it switched the theme to Contrast and left it there.
- Online library is now called Catalog.

## 0.4.43 (2026-12-21)

- Hold or right-click a book for Rename, Ungroup, Remove and More info. Tap the title to open details. The cover info icon is gone. The top menu has group and place actions.

## 0.4.42 (2026-12-21)

- Tap a footnote in an EPUB to read it without leaving the page. Tap outside the note to close it.
- Readmax on the web: open an EPUB, PDF or CBZ in your browser at https://readmax.shiroorkar.com/app/, with nothing to install. It keeps your place and settings in that browser.

## 0.4.41 (2026-12-20)

- My files is now a file manager for your library folders. It starts at your folders, the main folder first, with their sizes. Open a folder to see its files and folders with type, size, date and how far you have read. Sort by any column.
- In My files, + adds book files into the open folder or makes a new folder. Hold a row (right-click on a PC) to rename, move or delete files and folders on disk. A renamed or moved book keeps its place, groups and places. Deleting the last copy of a book removes it from your library on every device. On a PC, deletes go to the Recycle Bin.
- On a PC, books dropped on Readmax while My files shows a folder are copied into that folder.

## 0.4.40 (2026-12-20)

Not published on its own: its release run failed on the build PC. These changes reached you in 0.4.41.

- Settings > About has one update card. It shows your version, whether it is up to date and when Readmax last checked, with one button: Check, or Install when a new version is out. A failed check shows at the bottom. A dev build says it does not update.
- Settings is shorter. Reading pages come first (Text, Colours, Pages), then Folders, the PC pages and About. Pages and taps and Reading screen are now one Pages page. Rare options sit under More: text weight, indents, paragraph, word and letter spacing on Text, and what to leave out on Folders. Every option is still there.
- Shorter notes and labels across Settings, Account, Online library and Internet. Folders shows "scanned 10 minutes ago" instead of a full date.

## 0.4.39 (2026-12-20)

- Choose one sync direction for your account under Account > Advanced. Both ways is the default. Choose a main device to send changes from that device alone. Update all devices to use this rule.
- Readmax checks for changes every 20 seconds while in front. It also checks when you return and syncs when the connection comes back. Books and settings start syncing after three seconds. Reading progress syncs ten seconds after the last page turn.
- Book sync now checks again if a phone lists a book before its upload finishes. Account shows how many books are waiting.
- Rename a book in Book details. Its new title syncs with your settings. The file name stays the same. You can search by either title or restore the original.
- Messages appear at the bottom of the library and reader without moving the page. Notices disappear after five seconds. Errors and update offers stay until you dismiss them.

## 0.4.38 (2026-12-19)

- On Windows, a book drags as soon as you press and move the mouse, as in File Explorer; no more holding it still first. A click still opens it.
- Drop EPUB, PDF and CBZ files from File Explorer onto Readmax to add them. They are copied into your main folder, as Open a file does. Other files and folders are left out, and Readmax says so.
- The library moves more smoothly: books and groups glide to their new places after a drop, a sort or a delete, a book you pick up lifts and settles under the pointer, a drop shrinks into its group, and a drag that lands nowhere flies back.

## 0.4.37 (2026-12-19)

- Sync has a direction under Account, Advanced: Both ways (as before), Send only or Receive only, chosen per device. Send only shares this device's books, places and settings, and nothing from your other devices changes it. Receive only takes your other devices' changes and sends nothing back.
- The old readmax-releases repo is gone; every release, back to 0.4.0, is on [Readmax's Releases page](https://github.com/vaibhavshiroorkar/readmax/releases). A copy older than 0.4.36 finds no more updates: install the latest from there once, by hand.

## 0.4.36 (2026-12-17)

- Sync now carries everything that means the same on every device: groups and the books in them, tags, the order you put books in, your reading style (theme, font, spacing, status bar), the app's look, library sort, Online library catalogs and Internet sites. Text size, margins, tap zones and other settings that fit the screen stay per device. The newest change to each setting wins, so changes made on two devices both stay. Places from other devices now show their groups too.
- Updates now come from the Readmax repo itself, which is public: [github.com/vaibhavshiroorkar/readmax](https://github.com/vaibhavshiroorkar/readmax). This version still arrives through the old readmax-releases repo, and moves your copy over. If you use Obtainium on Android, point it at the new address.
- The homepage and privacy policy moved to [vaibhavshiroorkar.github.io/readmax](https://vaibhavshiroorkar.github.io/readmax/).

## 0.4.35 (2026-12-17)

- Remove from library works on any number of selected books, not only one. It asks first, saying how many.

## 0.4.34 (2026-12-17)

- Sync is now one switch under Account: on, your books and your place in each book are the same on all your devices. Signing in asks Google once for both and turns both on. Advanced turns either part off, and holds mobile data for books and Sync now. If you synced only your place before, that stays as it was until you switch Sync on.
- Sync keeps up on its own while Readmax stays open: every 5 minutes it picks up books and places from your other devices, as well as at start and when you come back to the app.
- A main folder from the first launch. On Windows, Readmax makes Documents\Readmax and starts there. On Android, it asks once: it makes Documents/Readmax and opens the folder picker inside it, so keeping it takes two taps. You can choose another folder, or skip and add one later. Change it any time in Settings, Folders and rules.

## 0.4.33 (2026-12-16)

- Places are now your own sub-libraries. Add a place asks only for a name and opens it, empty; + then has From your library, where you tick the groups and books it holds. All books still shows everything. Holding a group gives Add to a place, and so does selecting books; inside a place, Remove from takes them out again. A group opened in a place shows the place in its path, and Back returns there. Places sync to your other devices with your account; a group shows in a place there when that device has a group of the same name. Places from 0.4.31 become places holding their group.
- Check for updates, in Settings, About: asks for a newer Readmax now and offers to install it.
- The update notice has a close button. A version you close stays hidden, also after a restart; a newer version shows again.

## 0.4.32 (2026-12-16)

- Sync books, under Account: the same books on all your devices. Readmax copies each book once to a Readmax folder in your own Google Drive and gets the ones it is missing from there, so a book added on your PC shows up on your phone, at the same place. Before the first copy it says how many books and how much space, next to what your Drive has free. Google asks once more, for that folder only. On the phone, books move on Wi-Fi unless you allow mobile data, and the phone keeps 2 GB free. Large books resume where they stopped. Deleting a book in Readmax deletes it on every device; its Drive copy goes to Drive's trash for 30 days.
- Main folder, in Settings, Folders and rules: where downloads from Online library and the Internet tab, books from your other devices, and books you open on their own are saved. It starts as the folder downloads went to before. On Windows with no folder yet, Readmax makes Documents\Readmax.

## 0.4.31 (2026-12-16)

- Opening a group no longer shifts the screen: its path (Library > Fiction) now sits in the top bar where the title is, so the search box and books stay put. The group's books slide in as it opens, and slide back the other way when you go up.
- A group tile previews its books in the same order you see them inside the group.
- A small group's tile keeps all four places of its 2 by 2 preview, so its covers line up with a full group's.
- The side menu has a line below Internet, then your own places: Add a place picks one of your groups and lets you name it, and tapping the place opens that group. Hold a place to rename it or remove it from the menu.
- In scroll mode, the text stops above the status line at the bottom instead of running under it.

## 0.4.30 (2026-12-16)

- Smoother page turns. The page used to be repainted on every frame of a turn; now it slides as one layer, which cuts the drawing work of a turn about three times on the Android emulator.
- Books open sooner when you are signed in: Readmax no longer waits for Google Drive before opening a book when it synced in the last 30 seconds.
- A book fades in once its first page is ready, instead of showing a blank page and then the text. "Opening..." shows only when opening takes a moment.
- The Define sheet slides up once, with the meaning already in it, instead of growing after it lands.

## 0.4.29 (2026-12-15)

- Internet, a new item in the side menu: add the sites you get books from and browse them inside Readmax. A book you download there goes straight into your library folder and shows up in the library; a file that is not a book (EPUB, PDF, CBZ) is refused. The bar above a site has Close, Back, Reload and Open in browser, and the site stays open while you visit other screens. Readmax lists no sites of its own.

## 0.4.28 (2026-12-15)

- Sync your place in each book between your phone and PC. Sign in with Google under Account and sync is on: Readmax keeps a small file for each device in a hidden folder of your own Google Drive. A book opens where you last read it on any device, and says so with a way back when it jumped. While you read, a newer place from another device shows with Go there. Account shows when it last synced, with Sync now and an Off switch.

## 0.4.27 (2026-12-15)

- Groups work with sections. With Section by on (Folders, Tags, Series and so on), a group's tile shows inside each section that holds one of its books, so a "Re:Zero" group sits under "Light Novels". Drop a book on a book, drag tiles to order or nest them, and hold a tile to rename it, all inside a section. An empty group shows above the sections.

## 0.4.26 (2026-12-15)

- Drag a group to put it in order: drop it on the left or right edge of another group. Drop it on the middle of a group to put it inside, or on the bar at the top to move it up a level. Groups keep their order in every sort.
- Dropping a book on a book makes a group named Group (then Group 2, and so on) at once. Hold a group to rename it.
- New group is in the + menu, beside Add a book and Add a folder. The row at the top shows only the path, without New group or the three dots.
- Rename edits the name only; moving a group is a drag.

## 0.4.25 (2026-12-14)

- Settings has its own entry in the menu, above Account. Folders and rules moved out of the menu and into Settings.
- Groups are folders in your library. Drop a book on the middle of another book to make a group of the two, and drop more books on its tile. A tile shows the first four covers in it, and groups work inside groups too. Books in a group no longer crowd the main library; search still finds them. A path at the top (Library > Fiction > Fantasy) takes you back up.
- Faster: drawing missing covers no longer reloads the whole library after every single cover, and the library loads up to 50 times faster when many books are in groups.
- Website: a homepage and a privacy policy at vaibhavshiroorkar.github.io/readmax-releases, which Google needs before sign-in can leave Testing.

## 0.4.24 (2026-12-14)

- Library groups have browser-style tabs. Sort and Section by have separate choices, and Manual is the default. Drag a book to save its position in the current list.
- Tap the bottom-right + to add a book or folder. Adding a book keeps the library open. Hold a book to manage its groups or remove it, and tap its cover to read. Book details keeps metadata and file locations.
- The sidebar has My files, Folders and rules, and Account at the bottom. App settings opens from Account and shows the version at the bottom.
- Fixed first-page and thumbnail handling for PDFs and comics. Readmax retries missing cover art for PDF, EPUB, and CBZ and rebuilds cleared thumbnails. Choose an image in Book details to set a custom cover, or reset it to the book's own cover.

## 0.4.23 (2026-12-14)

- Each library card has a Book details button. With one book selected, the toolbar offers Remove from library. Both paths ask before removing the book and its reading progress. The original files stay on your device.

## 0.4.22 (2026-12-14)

- Book details has a Delete book button. Deleting removes the book and its progress from Readmax. The files stay on your device. Open the file again to put it back in your library.
- EPUBs show cover pages referenced by their guide, even if they also have a navigation document. Library thumbnails can now use covers linked from EPUB navigation. Rescan your folders to retry missing EPUB covers.

## 0.4.21 (2026-12-14)

- Share my library: on Windows, Settings, Share my library serves the folders you tick to your phone over home Wi-Fi. It is off by default. On the phone, Online library, Pair with a PC takes the PC's address and a 6-digit code, then the PC shows up as a catalog. Traffic is HTTPS with the PC's certificate pinned at pairing.

## 0.4.20 (2026-12-14)

- Search the web for selected text. Select a word, a sentence or a paragraph in a book and tap Search: Google opens in your browser on Windows, and in a Chrome tab over the book on Android (Back returns to the page). A word or short phrase still offers Define beside it.
- Group by Folders on Android: a file name with a stray `%` no longer leaves its whole path undecoded, so the book lands in the right folder.
- Code: Android path decoding in TypeScript and Rust runs the same test cases (`src/library/androidPaths.cases.json`).
- Code: `src/reader` split into `engine/`, `settings/`, `text/` and `ui/` folders. No change in behaviour.
- A small cover breaks its title between words only, never mid-word.
- Development: CI and release workflows use `checkout` v5, `setup-node` v5, `setup-java` v5 and `upload-artifact` v6, all on Node 24.
- Android: a library folder added before 0.4.13 could not take catalog downloads. The failed download now offers "Allow downloads", which opens the folder picker at that folder; choose it to allow writing, and the book saves. No need to remove and add the folder again.
- Research: top 10 reader pains, a ReadEra deep-dive, metadata sources and a 10,000-book benchmark (COMPETITORS.md, DECISIONS.md).
- Code: `CatalogsView` split into `SourceList`, `FeedView`, `DownloadButton` and `CatalogControls`. No change in behaviour.
- Code: the library's page switch moved out of `LibraryScreen` into `LibraryPage`. No change in behaviour.
- Code: `ReaderSheets` split into `TocSheet` and `TextControls`; `ReaderScreen` (603 to 315 lines) split into `ReaderBars`, `ReaderPanels`, `ReaderStatus`, `readerStyle` and `useBookFile`. No change in behaviour.

## 0.4.19 (2026-12-13)

- Hold a group in the side menu or on its tile (right-click on the PC) to open, rename or move, or delete it.
- Online library: the back button is an arrow beside the search box, so the search box has the row to itself. The intro is one sentence.
- A group with no books says so in one line.

## 0.4.18 (2026-12-13)

- A book opened for the first time starts on its cover page when it has one, instead of skipping to the start of the text. Swipe on to reach the text.

## 0.4.17 (2026-12-13)

- Drag books into groups. Hold a book still for half a second, then drag it onto another book to make "Untitled group" with both (its Rename sheet opens), or onto a group tile to put it there. Inside a group a drop moves the book, and a bar at the top moves it up a level (or out of a top-level group). Dragging works in All books grouped by None or Groups and inside your groups; it is off while searching or selecting.
- On the phone, a long-press selects once the book stays still for another half second, or when you let go, so the same press can lift a book to drag instead.
- Development: `npm run release:prepare -- X.Y.Z "title"` bumps every version file, stamps the changelog, commits and tags in one step. It refuses to run with uncommitted tracked changes or an empty Unreleased section.
- Development: the format and lint checks skip `.claude/`. A Claude session's worktree there made the pre-push format check fail on its build files.

## 0.4.16 (2026-12-13)

- All books opens on the book you read last: Recently read is the new default order (an order picked before resets once). The Continue reading row and menu item are gone; each cover still shows its progress.
- The side menu is shorter: All books, Online library, your groups, then Needs a look, Folders and Settings. Series and Tags left the menu: the Group chip shows them.
- Catalogs is now Online library, near the top of the side menu and in Add books ("Find books online").
- Groups inside groups: name a group `Fiction/Fantasy` and it sits inside `Fiction`. The side menu's Shelves section is now Groups, shown as a tree. Opening a group shows its subgroups as tiles, then its own books, with the path back above the title; Back steps up one level.
- Rename and delete a group from its page. Renaming moves its subgroups with it, and changing the path moves the group (`Fiction/Fantasy` to `Fantasy`). Deleting asks whether to delete the subgroups too or move them up a level. Books stay in the library.
- Add to group shows the tree, and New group accepts `/` to nest. A name that differs from another group's only in capital letters is refused.
- A text field in a sheet that starts focused keeps the focus, so typing reaches it.
- Development: the opened group page, the side menu tree and the group sheets have their own files, and the store's group code moved to `store/groups.rs`, so `LibraryScreen.tsx` and `store/library.rs` did not grow.

## 0.4.15 (2026-12-13)

- Select several books and add them to a group, move them to another group, or take them out of this one. Long-press a book on the phone; Ctrl-click or Shift-click on the PC. A new group can be made from the picker.

## 0.4.14 (2026-12-13)

- Group by, in the library: see your books as tiles by shelf, series, author, tag, reading status or folder. A book with two authors or tags shows under each. The choice is remembered.

## 0.4.13 (2026-12-13)

- Catalogs, in the side menu: browse and search Project Gutenberg, the Internet Archive or any OPDS catalog you add, and save free books straight into a library folder. Loans and paid books are left out and counted.
- Android: folders you add from now on keep write access, so catalogs can save into them. A folder added earlier says to add it again.

## 0.4.12 (2026-12-12)

- Word meaning: select a word in a book (long press on the phone) and tap Define. The meanings come from Open English WordNet 2026, built into the app, so they work offline. "running" finds "run", "mice" finds "mouse".
- Development: the pre-push hook skips the Android APK build; GitHub CI still runs it on every push.
- Settings > Account: sign in with Google, the account sync will use. Windows signs in through your browser and keeps the sign-in in Windows Credential Manager; Android uses Google's own account screens. Readmax asks only for its own hidden folder in your Drive. Not active until the Google project exists.
- The side menu no longer shows the round R logo above its items; the Readmax name stays as its title.
- Development: the pre-push hook reads the ref list git sends it. Unread, it made `git push` of a branch and a tag die with exit 141 after CI passed (twice for 0.4.11).

## 0.4.11 (2026-12-12)

- Settings, in the menu, in categories: Text, Colours, Pages and taps, Reading screen, Window (Windows), Library and About. The reader's Text, Theme and Layout buttons change the same settings. A reset puts reading settings back to their defaults.
- Text: a live preview, plus new options: hyphenation on or off, text weight, paragraph indent, space between paragraphs, word spacing and letter spacing. Each new option starts at the book's own style.
- Colours: the app's look can follow the system, or stay light or dark.
- Pages and taps: page turn animation on or off; taps on the page can go back and forward, go forward on both sides (one hand), or only show the bars.
- Reading screen: pick what the status line shows (chapter, time left, progress, clock). On Android, keeping the screen on is now a choice.
- Windows: Settings can make the close button quit Readmax instead of hiding it to the tray.
- Android: Readmax checks for a newer APK when it starts and offers to download it. Android's installer does the rest; the first time, Android asks you to allow installs from Readmax. Works from this version on.
- Android: pull down on the library to check your folders for new books. The spinner stays until every folder has been scanned, or 30 seconds.
- Fixed: the Add books sheet drew its two choices as boxes stuck together. The library's button style was overriding the sheet's.

## 0.4.10 (2026-12-12)

Test build: your own reading fonts, the tray on Windows, and the new name.

- Your own reading fonts: Add font on the Text sheet takes a TTF or OTF file, such as a Bookerly you own. Readmax keeps a copy, so the font keeps working if the original moves. Add the bold and italic files too and the book uses them. Remove it from the same sheet; a removed font falls back to Garamond.
- The app is now called Readmax (was ReadMax) everywhere: window, installer, tray, Android launcher. Your library and settings stay where they were: they are keyed to the app id, which did not change.
- Windows: closing the window hides Readmax to the tray instead of quitting. Click the tray icon to bring it back; its menu has Open Readmax and Quit.
- Windows: opening Readmax while it runs brings the open window forward instead of starting a second copy.

## 0.4.9 (2026-12-12)

Test build: page taps fixed, and a second reading font.

- New reading font: Literata, the font Google Play Books uses (open licence, SIL OFL). Pick it in the Text sheet. Bookerly cannot be bundled: it is Amazon's own font.
- A tap on the page edge slid to the next page and then jumped back, so two taps moved one page. The snap that follows every touch measured the page position in device pixels (386.667) against an exact offset (386.75), never saw them as equal, and animated back to the old page after the turn. Swipes were not affected. Readmax now patches foliate-js at build time to accept a position within a pixel.

## 0.4.8 (2026-12-12)

Test build of M4's Android work and smoother motion.

- Smoother: pages slide when they turn, and a swipe drags the page with your finger. Sheets slide away when they close instead of vanishing, and a drag down on a sheet's top edge closes it. The reader's bars slide in and out, and a theme change fades.
- Closing a book returns to the library where you left it, scrolled to the same place, instead of reloading it from the top. The book opens over the library and slides away when you close it.
- Android: the volume keys turn pages while a book is open (volume down reads on). The Layout sheet can give them back to the volume. Outside a book they change the volume as usual.
- Android: the screen stays on while a book is open.
- The faint line under the page shows the time left in the chapter.
- The menu drawer and its shade fade both ways, and a drag to the left closes the drawer. Buttons shrink a little under your finger.
- On a phone, Book details (long-press a book) opens as a bottom sheet like the rest. On a PC it stays a side panel, which now slides out when it closes.
- Android: the library rescans its folders each time the app comes back to the screen, at most every 30 seconds. It already rescanned at launch, and Folders has Rescan by hand.
- A comic without its own title showed its file name with the extension ("sample.cbz"): the reader saved the file name as the title. It no longer does, and the upgrade clears titles saved that way.
- Android: a book opened from Recent or Downloads showed an id like `msf:42` as its file name. Readmax now keeps the name the file's app reports.
- Android: a folder you pick and then cancel, or one that overlaps a library folder, no longer keeps Readmax's read access to it.
- E-ink mode, in the Theme sheet: nothing moves, the page turns pure black on white (the new Contrast theme), and the screen flashes black every 5, 10 or 20 page turns to clear the ghost of earlier pages.
- Android: "Open a file" uses Readmax's own file picker, which keeps access to the file. Before, the book failed to open after a restart with a permission error. A book opened the old way now says to open it again with "Open a file", and long error text wraps instead of running off the screen.
- CI builds the Android APK on every push, so an error in the Android code shows up before a release.

## 0.4.7 (2026-12-12)

Test build of the new look.

- New look, built from the approved mockup in `design/phone-ui-mockup.html`. The interface is black, white and gray in the system font; color comes from the covers, and Garamond stays in the book.
- Library on a phone: a top bar with a menu button, and the sidebar slides in from the left. Search and sort chips sit under the title. One "Add books" button floats bottom right and offers "Add a folder" or "Open a file". "Continue reading" is a row of cards with a progress bar. On a PC the sidebar stays docked and "Add books" sits in the header.
- Reader: the book fills the screen. A tap in the middle shows a top bar (back, title, chapter) and a bottom bar with a progress slider and labeled tools: Contents, Text, Theme and Layout (Contents, Theme and Page fit for PDFs and comics). Each tool opens a bottom sheet; on a PC the sheet floats as a card. Turning a page hides the bars, and a faint line shows the chapter and progress.
- Reader: the Text sheet previews each font in its own face, and has size, line spacing, margins, column width (wide screens) and alignment.
- Reader: a Black theme, pure black for OLED screens.
- Android: the back button closes a sheet, then the reader, then the drawer, and only then leaves the app. Before, it left the app from the reader.
- Android: the status and navigation bars take the color of the page under them, so a dark book has dark bars.
- Touch screens no longer keep a gray hover circle on a button after a tap.
- Reader: a contents entry the reader cannot find in the book now says so in the bottom bar. Before, the tap did nothing.

## 0.4.6 (2026-12-11)

- Reader: Garamond (EB Garamond, bundled) is the default font on every device. "Book" still uses the publisher's font. On a phone the four font choices wrap below their label.

## 0.4.5 (2026-12-11)

- Covers: books added with "Open a file" got no cover, title or author, since only folder scans read them. They are now read when opened. Books opened that way before get theirs at the next start.
- Covers: EPUBs that point only to a cover page (by `<guide>` or by `<meta name="cover">` naming a page) now show the picture on that page. EPUBs that got no cover before are read again at the next scan.
- Samples: "The Painted Map", an EPUB with a cover image and a picture in its text.

## 0.4.4 (2026-12-11)

- New app icon: a white R on a black tile, drawn like NoteMax's N. Android gets an adaptive icon with a themed (monochrome) layer. The sources are in `src-tauri/app-icon/`; `npm run icons` makes every size.
- Android: "Open a file" failed with "file error". It read the picked file's size with a desktop-only call, and took the format from the URI, which may hold no name. It now asks the file's provider for its name, size and date.

## 0.4.3 (2026-12-11)

Test build for Android folder scanning.

- Android: add book folders with the system folder picker. The same scanner as on Windows runs over them: preview, rules, `.readmaxignore` files, series, covers, duplicates and missing files. Books open from the library. Removing a folder gives back its read access.
- Android: "Open a file" accepts the `content://` file the system picker returns.
- Android: PDF covers are saved. The page sends cover bytes as JSON there, and Readmax now accepts both forms.
- Phones: three covers per row, and the import dialog fits the screen.
- Android paths show as their place in storage ("Books/Novels"), not as `content://` addresses.
- Android: the app no longer draws under the status bar or the gesture bar. The insets are applied natively, because WebViews older than version 140 report wrong `safe-area-inset` values.
- Benchmark screen: "Copy results" and a selectable box with the full report, so results come off a phone without USB.
- Research: how Android reads book folders. Readmax extends its own Kotlin plugin; the comparison is in DECISIONS.md.

## 0.4.2 (2026-12-11)

- The library looks finished: the sidebar is lighter than the page and the details drawer lighter again, buttons have hover, pressed and focus states, and a warm brass accent marks what is current and in progress. Light and dark follow the system.
- The home view opens with a "Continue reading" row of large covers, then all books. Missing books no longer show under "Continue reading".
- Every sidebar item has an icon next to its label, and shelves get a "+" button.
- A first-run welcome when the library is empty: "Add a folder", or open a single file.
- The update offer is styled again. 0.4.0 and 0.4.1 showed it as plain text, because its styles went away with the old home screen.
- Covers lift slightly under the pointer, and the details drawer slides in. Both stay still when the system asks for reduced motion.

## 0.4.1 (2026-12-11)

- The Android build works again. The library's folder picker used a desktop-only dialog call; on Android, adding a folder now says it is not available yet (it comes in M4).
- Local CI type-checks the Android build too, so desktop-only code fails before a tag instead of in the release build.

## 0.4.0 (2026-12-11)

Tagged but never published: its Android build failed. 0.4.1 carries the same changes.

- The start screen is now the library: a cover grid with search, sort, series, shelves, tags, "Continue reading", duplicates and missing files. Each book has a details panel for its series, shelves, tags and files.
- Add the folders where your books live. Readmax reads nothing else. Before importing, a preview shows what it found and what it will leave out, with examples for each rule.
- Exclude rules in gitignore syntax, globally and in a `.readmaxignore` file per folder. Defaults leave out hidden folders, `Android/`, `WhatsApp/`, `Telegram/`, invoices, receipts, PDFs under 50 KB and PDFs under 5 pages.
- Import runs in the background with progress. It reads title, author and series from EPUB, ComicInfo.xml and PDF metadata, makes cover thumbnails (PDF covers drawn with PDF.js), and on a rescan skips files whose size and modified time did not change.
- Series come from book metadata first, then from numbered file names, then from numbered folders. Each book shows where its series came from, and you can set it yourself.
- Library folders are watched on Windows: new, changed and deleted files show up within a few seconds. All folders are rescanned on start.
- Database schema v2: one book can live at several paths, so moving a file keeps your place. Existing books and positions carry over, and the old database is kept as `readmax.db.v1.bak`.
- `npm run samples` also writes `samples/generated/library/`, a messy folder for testing the import.

## 0.3.1 (2026-12-11)

- Windows installer that updates itself. On start, Readmax checks the public [readmax-releases](https://github.com/vaibhavshiroorkar/readmax-releases) repo and offers "Install and restart". The update must carry the Readmax updater signature.
- Signed Android APK in each release, for install and updates through Obtainium.
- The home screen shows the app version.
- Release workflow: a version tag builds and signs both, and `npm run release:publish -- vX.Y.Z` uploads them.

## 0.3.0 (2026-12-11)

- Open EPUB, PDF and CBZ from a file dialog on Windows. The home screen lists recent books.
- Reader settings, saved per device: paged or scrolled, light, sepia or dark theme, font, text size, line spacing, margins, column width, justification, and page fit for PDF and comics.
- Tap zones (left, middle, right), arrow keys, Page Up/Down and Space. A middle tap hides or shows the bars.
- Table of contents panel.
- The reading position is saved on each page turn by the reader (not on re-layout) and restored on open: a CFI with a text snippet for EPUB, a page index for PDF and comics.
- Books are identified by a partial MD5 of their content (KOReader scheme). Rust keeps books and positions in SQLite and reads only files the user picked.
- Content Security Policy: scripts inside books are blocked in release builds.
- PDF.js runtime files now ship in release builds (they were missing, so PDFs would have failed outside dev). `scripts/checks/check-dist.ts` guards this in CI.
- `npm run samples` writes test books: a novel, a scripted EPUB for the CSP check, a PDF and a comic.

## 0.2.0 (2026-12-11)

- foliate-js vendored as a git submodule (`vendor/foliate-js`, pinned commit). Clone with `--recurse-submodules`.
- Benchmark book generator: `npm run bench:fixture` writes the same EPUB on every machine.
- `ReaderView`: React wrapper around `<foliate-view>`.
- Benchmark screen, in dev builds and builds made with `VITE_BENCH=1`: page-turn timing (layout and paint) and Android folder-scan timing. Results go to the log as `BENCH_RESULT` and `SCAN_RESULT` lines.
- Android project (`src-tauri/gen/android`) builds and runs on the emulator.
- `library` Tauri plugin (`src-tauri/plugins/library`): Android folder picker with a kept read grant, and two tree listers to compare.
- `scripts/bench/push-scan-folder.sh`: puts a fixed 500-file tree on a device.
- CI checks out submodules and checks every crate in the Cargo workspace.
- M1 measurements for Windows and the Android emulator, in [DECISIONS.md](DECISIONS.md).
- `docs/COMPETITORS.md`: competitor research (apps, user opinion, media, sources) and a living table of what Readmax takes from each app.

## 0.1.0 (2026-12-11)

- Tauri 2 + React + Vite + TypeScript app that opens an empty Readmax window.
- Lint (ESLint), format check (Prettier), tests (Vitest, cargo test) and clippy.
- One CI script, `scripts/ci_local.sh`, run by GitHub Actions and by a pre-push hook.
- Project docs: README, pending list, decision log, security notes.
