# Clean app: update check, Settings, shorter text

Requested 2026-12-20: "Improve Check for updates button, clean up redundant
text, improve settings section, and basically make the app clean."

Status: waiting for approval. Off limits: My files (another session), the
library and hold menu layout (redesign on hold; text-only fixes there).

## 1. Check for updates (Settings > About)

Today: a plain, unstyled browser button under a tagline. A dev build answers
only after a tap, and the start-up check never says when it ran.

After: one card at the top of About.

| State              | Title                    | Line under it                                  | Button                                                   |
| ------------------ | ------------------------ | ---------------------------------------------- | -------------------------------------------------------- |
| Checked            | Readmax 0.4.39           | Up to date. Checked 5 minutes ago.             | Check                                                    |
| Never checked      | Readmax 0.4.39           | Not checked yet.                               | Check                                                    |
| Checking           | Readmax 0.4.39           | Checking...                                    | (disabled)                                               |
| Found              | Version 0.4.40 available | You have 0.4.39.                               | Install and restart (PC), Download and install (Android) |
| Downloading        | Downloading 0.4.40       | 42%                                            | none                                                     |
| Android permission | Version 0.4.40 available | Allow installs from Readmax, then tap Install. | Install                                                  |
| Handed to Android  | 0.4.40 downloaded        | Tap Update in Android's prompt.                | none                                                     |
| Dev build          | Readmax 0.4.39 (dev)     | Dev build: updates are off.                    | none                                                     |

- A failed check goes to the bottom snackbar ("Could not check for updates:
  ..."); the card goes back to its last good line.
- "Checked ..." counts the silent start-up check too. The time is kept in
  localStorage, so it survives a restart.
- The About row in the Settings list shows "0.4.39, up to date" or "Update:
  0.4.40". The "Version 0.4.39" footer under the list goes (it repeated About).
- The tagline "A reader for EPUB, PDF and comic books..." goes. Licences stay.

## 2. Settings

List page:

- Two groups: Reading (Text, Colours, Pages) and Library and app (Folders,
  Window and Share my library on a PC, About).
- Merge "Pages and taps" and "Reading screen" into one "Pages" page: page
  turns, taps, PDF fit, volume keys, then the status line and Keep the
  screen on. Both are short, and both are about the page while reading.
- Rename "Folders and rules" to "Folders".
- Shorter row hints: "Font, size, spacing", "Themes, e-ink, app look",
  "Turns, taps, status line", "Watched folders, what to skip", "Close
  button", "Read PC books on your phone".
- Drop the intro "For this device. The Text, Theme and Layout buttons...".
  It is half wrong since sync (themes and fonts sync; size and margins do
  not) and the reader's buttons say what they change.
- Reset reading settings: the note "Fonts you added, your library and your
  place in each book stay." shows only while asking "Tap again to reset".

Each page: the same small grey section labels (`sheet-label`) everywhere.
Folders today uses big headings; it changes to match.

- Text: common first (preview, Font, Size, Line spacing, Margins,
  Alignment, Hyphenation). Text weight, First line indent, Paragraph space,
  Word spacing and Letter spacing go under a collapsed "More" section.
- Colours: "The app's look" becomes "App theme"; "Like the system" becomes
  "System"; its note becomes "Books keep their own theme."
- Pages: the three-sentence tap note becomes one line, "Side thirds turn
  the page; the middle shows the bars." Tap options read "Left goes back",
  "Both forward", "Swipe only". Animation note: "Off on e-ink screens".
  "Keep the screen on" loses its note "While a book is open".
- Folders: the main folder note becomes "Downloads and synced books go
  here." Scan time reads "scanned 10 minutes ago", not a full timestamp.
  What to leave out and the PDF size limits go under a collapsed "More"
  section, with a two-line note.
- Window: note "Hidden, Readmax still adds new books from your folders."
- Share my library: intro "Read these folders' books on your phone over
  home Wi-Fi, only while sharing is on." Firewall note: "If Windows asks,
  allow Readmax on private networks."
- Account (text only, the sync layout stays): signed out "Sync your books
  and reading places across devices." Shorter sync notes, for example "On:
  books, places, groups, tags and settings sync." and the Progress and
  settings note cut to one sentence.

Nothing is dropped. Every option stays reachable.

## 3. Shorter text elsewhere

- Online library: intro "Free books from OPDS catalogs, such as your own
  Calibre, Kavita or Komga." The form button "Add catalog" under the heading
  "Add a catalog" becomes "Add". Same for "Add a site" / "Add site".
- Internet: drop "Books you download go into your library." (the Saves to
  line under it says where). "Saves to C:/Books, your main folder. Change it
  in Settings, Folders and rules." becomes "Saves to C:/Books. Change it in
  Settings, Folders."
- Library empty states: "Empty for now. Use + to add groups and books from
  your library." becomes "Use + to add groups and books."
- First-run folder sheet and the import dialog: "Settings, Folders and
  rules" becomes "Settings, Folders".
- Update snackbar: the Android permission text is cut to "Allow installs
  from Readmax, then tap Install."
- Reader bars, sheets and the side menu were read through and are already
  short; no change planned there.

## Tests

- UpdateCheck: one test per state above, failing first (the current
  component has no last-checked line, no dev line).
- useUpdate: the start-up check records the time; a failed manual check goes
  to the snackbar.
- categories: Pages holds the status line options; the list has no Reading
  screen row.
