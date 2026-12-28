# The library in a browser (web step 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the real library screens run in a browser without an account, on the same Rust code as the apps, and the apps behave exactly as before.

**Architecture:** the store and the rules around it move to a crate without Tauri, `src-tauri/core/`. The apps keep thin wrappers. A second small crate, `src-tauri/web/`, compiles the core to WebAssembly. It runs in one background worker that owns the database, the books and the covers in the browser's private storage (OPFS).

**Tech Stack:** Rust 2024, rusqlite 0.44.0, sqlite-wasm-rs 0.7, sqlite-wasm-vfs 0.3.1 (`sahpool`), wasm-bindgen 0.2.130, React, Vite, vitest.

**Spec:** [The full Readmax in a browser](../specs/2026-12-24-web-full-design.md)

## Before starting

All four must be true:

1. The trial (step 1) said yes, and its numbers are in DECISIONS.
2. 0.5.17 (favourites, schema 16) is on `main`, and this branch is on top of it.
3. The main Readmax chat gave the go and the build slot.
4. No other session changes `src-tauri/src/{store,books,library,fonts}`.

## Global Constraints

- Only one Rust build at a time on this PC, with at least 10 GB of commit memory free.
- Nothing reaches `main` without the main chat's go. Until task 4 is on `main`, a push that touches `src/` or `site/` publishes the website at once.
- No schema change, no new Drive file format, and no change to any command's name, arguments or answer.
- Made-up books only. Test builds use their own identifier. Never the user's sign-in, Drive or library.
- No change in Google Cloud or Cloudflare. No server.
- The download as sent stays under 4,000,000 bytes.
- Books are read in pieces, never copied whole into WebAssembly memory. One exception, as in the apps: a PDF up to 64 MB, to count its pages.
- Text on screen: plain ASCII, short sentences.
- Not in this step: sign-in, sync, offline use, own fonts, word meanings, Add a folder, catalogs, website links. They are hidden, not broken.

## Review Focus

1. **Two different files with the same id.** Ids come from samples of the file, so a PDF with notes added can share one. The browser keeps one file per id. It compares whole files, keeps the first, and lists the second under Library problems. Never silently "already here". (Task 6)
2. **The browser dies halfway through adding a book.** The library never lists a book whose file is missing. A leftover file is removed at the next start. (Task 6)
3. **The disk is full.** The book is not added, the message says so, and the library still opens. (Task 6)
4. **A second tab while a book is open in the first.** The last page turn is saved before the first tab lets go. (Task 5)
5. **A private window, or a browser without this storage.** Readmax opens, keeps books in memory, and says "Nothing is kept after you close this window". (Task 5)

## How to prove that the apps did not change

Run after tasks 1, 2, 3 and 9. "Old" is the released 0.5.17, built from its tag.

| Check              | How                                                                                                           | Passes when                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Files only moved   | `git show -M100% --summary <commit of task 2>`                                                                | Every moved file says `rename ... (100%)`        |
| No test lost       | `cargo test --workspace -- --list` before and after, names sorted, crate names cut off                        | Nothing is missing after; new tests may be added |
| All tests pass     | `bash scripts/ci_local.sh`, which includes clippy for Android                                                 | "All CI steps passed"                            |
| Same commands      | The `generate_handler!` block in `lib.rs`                                                                     | No difference from the tag                       |
| Same answers       | `library-answers.mjs` (task 1) against an old and a new debug build, on Windows and on the emulator           | The two files are equal                          |
| Same database      | A library made by old, opened by new, then by old again. Compare `sqlite_schema`, `user_version` and all rows | Equal, and old still opens it                    |
| Same speed         | `library_books` with 10,000 made-up books, middle of 15, old and new taken in turns                           | New is within 10%                                |
| Same size          | Setup file and APK                                                                                            | Within 2%                                        |
| By hand, both apps | Add a folder, open a book, turn pages, restart, rename, custom cover, delete, My files, Library problems      | As in 0.5.17                                     |

## File structure

```
src-tauri/
  core/                    readmax-core: no Tauri, no windows, no network
    build.rs               sets cfg(desktop) and cfg(mobile), as tauri-build does
    src/error.rs           moved
    src/fonts.rs           moved: error.rs names its error
    src/store/             moved, all of it
    src/books/             hash.rs, models.rs, formats.rs
    src/library/           covers, meta, models, rules, scan, series, source, walk (moved)
                           actions.rs (new): what commands decide
                           browser_files.rs (new): My files without a disk
  web/                     readmax-web: the core for a browser, wasm-bindgen
  src/                     the apps: commands, windows, sync, network
src/web/
  worker.ts                owns database, books and covers; one job at a time
  files.ts                 books and covers in OPFS
  library.ts               the page's side: starts the worker, sends calls
  tab.ts                   one tab at a time
  commands.ts              every command: core, worker, page or hidden
  carryOver.ts             the five books kept by today's web reader
src/platform/abilities.ts  what this platform can do
```

The core uses the same module names as the app today. The app re-exports them (`pub use readmax_core::store;`), so code that says `crate::store::Store` stays as it is.

---

### Task 1: Record today's answers, and untie the files in place

**Files:**

- Create: `scripts/debug/library-answers.mjs`, `src-tauri/src/books/formats.rs`, `src-tauri/src/library/problem_list.rs`
- Modify: `src-tauri/src/books/{mod,commands,models}.rs`, `src-tauri/src/library/{scan,problems}.rs`, `src-tauri/src/share/feed.rs`, `src-tauri/src/store/{mod,share}.rs`, `src-tauri/Cargo.toml`

**Interfaces:**

- Produces: `node scripts/debug/library-answers.mjs <port> <books-folder> <out.json>`
- Produces: `books::formats::{BOOK_FORMATS, FORMAT_NAMES, FileInfo, file_info(&Path) -> Result<FileInfo>}`, still reachable under the old names
- Produces: `books::models::SharedBook` (today's `share::feed::Book`, re-exported there)
- Produces: `library::problem_list::{Problems, list(&Store) -> Result<Problems>}`
- Produces: a cargo feature `testing`, on for tests, that shows `Store::in_memory`, `source::testing` and `meta::testing_*` to other crates

- [ ] **Step 1: Write `library-answers.mjs`.** It connects like `cdp-eval.mjs`, adds the folder with `debug_pick_folder` and `add_picked_folder`, waits for `library:scanned`, then calls in a fixed order: every reading command of the appendix under Reading, Marks, Library, Groups, Covers, Problems, Rules, Main folder and My files; one change of each kind; and the reading commands again. It writes sorted JSON. Times over 1e12 become `"time"`, and the folder's own path becomes `"<folder>"`. A command that fails writes its message.
- [ ] **Step 2: Run it twice against one 0.5.17 debug build,** each time with an empty data folder. Expected: two equal files. Otherwise fix the script, since it cannot prove anything yet. Keep the file outside git as the baseline, for Windows and for the emulator.
- [ ] **Step 3: Record the test names.** `cargo test --manifest-path src-tauri/Cargo.toml --workspace -- --list`, kept next to the baseline.
- [ ] **Step 4: Untie, in place.** Move the listed items. No function body changes. `scan.rs` then no longer names `books::commands`, `store/share.rs` no longer names `share::feed`, and `library_problems` calls `problem_list::list`.
- [ ] **Step 5: Check.** In `store/`, `error.rs`, `fonts/mod.rs`, `books/{hash,models,formats}.rs` and the eight moved `library` files in the tree above, `grep -n "tauri\|commands::\|share::\|worker::"` finds only comments. Then run the CI and the answers.
- [ ] **Step 6: Commit** "Library code no longer names Tauri files, ready to move".

### Task 2: The move

**Files:**

- Create: `src-tauri/core/{Cargo.toml,build.rs,src/lib.rs,src/books/mod.rs,src/library/mod.rs}`
- Move, unchanged: the files listed in task 1, step 5, and `library/problem_list.rs`
- Modify: `src-tauri/Cargo.toml` (`members = ["core", "plugins/*"]`), `src-tauri/src/{lib,books/mod,library/mod}.rs`

**Interfaces:**

- Produces: crate `readmax-core`, version `0.0.0` so that releases need not touch it, with public modules `error`, `fonts`, `store`, `books::{hash, models, formats}` and `library::{covers, meta, models, problem_list, rules, scan, series, source, walk}`

- [ ] **Step 1: `core/build.rs`** prints `cargo::rustc-check-cfg` for both names, `desktop` for Windows, macOS and Linux, `mobile` for Android and iOS, and neither for `wasm32`.
- [ ] **Step 2: `git mv` the files,** add the module lists, and re-export them from the app. Move the dependencies that only the core uses. Where a moved file needs any other edit, stop and make that edit in place first, in a commit before this one.
- [ ] **Step 3: Run the proof table,** all of it but the last row.
- [ ] **Step 4: Commit** "The library store moves to its own crate". This commit holds nothing else, so its review is short.

### Task 3: Decisions leave the commands, and readers take any source

**Files:**

- Create: `src-tauri/core/src/library/actions.rs`
- Modify: `src-tauri/core/src/{store/mod.rs,library/scan.rs,library/covers.rs,library/meta/*.rs}`, `src-tauri/src/library/{commands,worker}.rs`

**Interfaces (all in `readmax-core`):**

```rust
// library/meta/mod.rs
pub trait ReadSeek: Read + Seek {}
pub fn read_meta(path: &Path, format: &str) -> Result<BookMeta, MetaError>; // as today
pub fn read_meta_from(file: Box<dyn ReadSeek>, format: &str) -> Result<BookMeta, MetaError>;

// library/covers.rs
pub trait CoverFiles {
    fn save(&self, key: &str, jpeg: &[u8]) -> std::io::Result<()>;
    fn remove(&self, key: &str);
}
pub struct CoverDir<'a>(pub &'a Path); // the apps: a folder, as today

// store/mod.rs
pub fn open_with(path: &Path, exists: impl Fn(&Path) -> bool) -> rusqlite::Result<Store>;

// library/actions.rs
pub struct Covers<'a> { pub cached: &'a dyn CoverFiles, pub custom: &'a dyn CoverFiles }
pub fn delete_book(s: &mut Store, covers: &Covers, hash: &str, now: i64) -> Result<()>;
pub fn delete_group(s: &mut Store, covers: &Covers, path: &str, subgroups: bool) -> Result<()>;
pub fn save_rules(s: &Store, rules: &Rules) -> Result<()>;
pub fn make_cover(bytes: &[u8]) -> Result<Vec<u8>>; // refuses over 20 MB, scales
pub fn store_cover(s: &Store, covers: &Covers, hash: &str, jpeg: &[u8], custom: bool, now: i64) -> Result<i64>;
pub fn reset_custom_cover(s: &Store, covers: &Covers, hash: &str) -> Result<()>;
pub fn note_open(s: &Store, hash: &str, error: Option<&str>, now: i64) -> Result<()>;
```

- [ ] **Step 1: Write the failing tests.** In `meta/mod.rs`, `every_format_reads_the_same_from_bytes_as_from_a_path`: for each test book, `read_meta_from(Cursor)` equals `read_meta(path)`. In `store/mod.rs`, `an_old_backup_is_kept_when_only_the_caller_can_see_it`: a version 1 database with `exists` answering yes opens and makes no new backup. In `actions.rs`: `a_failed_custom_cover_leaves_no_file`, `a_new_custom_cover_replaces_the_old_file`, `a_bad_rule_is_refused_before_anything_is_saved`, `deleting_a_book_removes_both_covers`.
- [ ] **Step 2: Run them.** Expected: they do not compile, since the names do not exist.
- [ ] **Step 3: Implement.** Bodies come from today's commands. `open` calls `open_with(path, Path::exists)`. `Archive` becomes a zip over `Box<dyn ReadSeek>`. A PDF over `READ_LIMIT` is still skipped, by seeking to the end. The apps' commands keep their locking: a cover is scaled while the store is not locked.
- [ ] **Step 4: Run the proof table,** all of it but the last row. A larger scan is timed too, old and new, since each read now goes through a box: 1,000 made-up EPUBs, within 10%.
- [ ] **Step 5: Commit** "What library commands decide moves into the core".

Tasks 1 to 3 change no web page. They can go to `main` with any app release, once the main chat agrees. That keeps other sessions close to this branch.

### Task 4: The website follows releases, not pushes

**Files:**

- Modify: `.github/workflows/pages.yml`, `.github/workflows/release.yml`, `CLAUDE.md` (Releasing, step 6)

**Interfaces:**

- Produces: `gh workflow run pages.yml --ref main -f tag=vX.Y.Z` builds `/app/` from that tag. Without a tag, the latest release's tag. `site/` always comes from `main`.

- [ ] **Step 1: `pages.yml`** starts on a push to `main` that changes `site/**` or itself, and by hand. It checks out `main` for `site/`, and the tag into a second folder for `npm run build:web`. It runs on `main` in all cases: the `github-pages` environment may refuse a tag (assumed, GitHub's default rule).
- [ ] **Step 2: `release.yml`,** last step of the publish job: start `pages.yml` with the new tag. It needs `actions: write`, for that job only.
- [ ] **Step 3: Check.** On GitHub, start it by hand with the current release. Expected: the live page's files are the same as before, by hash. Then push a harmless `src/` change with a normal release and confirm that no Pages run starts from the push.
- [ ] **Step 4: Commit** "Website: published with each release". This must be on `main` before any task below.

### Task 5: The core in a worker, with one tab at a time

**Files:**

- Create: `src-tauri/web/{Cargo.toml,src/lib.rs,src/commands.rs,src/reader.rs}`, `scripts/assets/build-core.ts`, `src/web/{worker,library,tab,files}.ts` with tests
- Modify: `src-tauri/Cargo.toml`, `package.json` (`build:web` builds the core first), `.gitignore` (`src/web/pkg/`), `scripts/checks/check-web-dist.ts`, `scripts/ci_local.sh`, `.github/workflows/pages.yml`

**Interfaces:**

- Consumes: `Store::open_with`, `library::actions`, `CoverFiles`
- Produces, Rust: `#[wasm_bindgen] impl Library { open(files: &JsValue) -> Library; call(&mut self, command: &str, args: &str, now: f64) -> Result<String, JsError>; cover_changes(&mut self) -> JsValue }`. `args` and the answer are JSON with the apps' field names.
- Produces, page: `startLibrary(): Promise<LibraryClient>`, `client.call<T>(command, args?, transfer?): Promise<T>`, `client.kept: "browser" | "memory"`
- Produces, `tab.ts`: `holdLibrary(onAsked: () => Promise<void>): Promise<"held" | "elsewhere">`, `takeOver(): Promise<void>`

- [ ] **Step 1: Write the failing Rust tests** in `web/src/commands.rs`, run on Windows with `Store::in_memory`: `answers_have_the_same_json_as_the_apps` (books, groups, marks, rules and problems, against the apps' types) and `an_unknown_command_is_an_error_with_its_name`.
- [ ] **Step 2: Write the failing page tests:** `jobs_run_one_after_the_other` (a slow first job, a fast second), `a_failed_job_does_not_stop_the_next`, `a_second_tab_is_told`, `the_first_tab_saves_before_it_lets_go`, `without_storage_the_library_is_kept_in_memory`.
- [ ] **Step 3: Implement.** `call` is a `match` on the command name, one line for each. The worker keeps one queue, because opening files is asynchronous and the database is not. `tab.ts` uses a Web Lock named `readmax-library` and a `BroadcastChannel` to ask for it. The one that lets go waits for `save_position`, closes the database, then shows "Readmax is open in another tab" and "Use it here".
- [ ] **Step 4: Storage pool.** It needs a slot for the database, its journal and each backup. Add slots at start until four are free (`add_capacity`). Test: a version 1 database upgrades, and a second start with the backup there opens.
- [ ] **Step 5: Build and size.** `build-core.ts` finds the NDK's clang, as the trial did. `check-web-dist.ts` fails over 4,000,000 bytes, gzip. `ci_local.sh` gets clippy for `wasm32-unknown-unknown`, `-p readmax-web`. `pages.yml` installs the target and caches the Rust build.
- [ ] **Step 6: Check in Chrome, Edge and Firefox** with the trial's method: 10,000 books, three kills while saving, a second tab. Expected: no reported save lost.
- [ ] **Step 7: Commit** "Web: the library core runs in a worker".

### Task 6: Books, covers, and the five kept today

**Files:**

- Create: `src/web/carryOver.ts`, `src/web/covers.ts`, tests
- Modify: `src-tauri/core/src/library/scan.rs`, `src-tauri/web/src/{commands,reader}.rs`, `src/web/{worker,files}.ts`, `src/library/ui/Cover.tsx`

**Interfaces:**

- Produces, core: `scan::add_file(s: &Store, covers: &dyn CoverFiles, file: Box<dyn ReadSeek>, info: &FileInfo, path: &str, hash: &str, now: i64) -> Result<BookEntry>`. `import_single` uses the same inner function.
- Produces, `reader.rs`: `struct Picked(web_sys::File)` with `Read + Seek`, through `FileReaderSync` and `slice`, 256 KB at a time
- Produces, storage: a book is `books/<hash>`, a cover `covers/<hash>.jpg`, a custom one `custom/<hash>-<version>.jpg`. In the database the browser is one folder with the path `browser:/`, and a book's path is `browser:/<name>`. No file is ever renamed on disk.
- Produces, `covers.ts`: `useCoverSrc(url: string | null): string | null`. In the apps it returns `url`. On the web it reads the file and makes a blob address, given back when the tile goes.

- [ ] **Step 1: Write the failing tests.** Rust: `a_book_added_from_bytes_equals_one_added_from_a_path` for each format. Page, with files in memory: `adds_several_books_and_one_bad_file_does_not_stop_the_rest`, `the_same_file_again_is_already_here`, `a_different_file_with_the_same_id_is_a_problem_not_a_copy`, `no_row_without_a_file` (stop between the two), `a_file_without_a_row_goes_at_the_next_start`, `a_full_disk_adds_nothing_and_says_so`, `two_books_with_one_name_both_stay` (`free_name`).
- [ ] **Step 2: Implement adding,** in this order: read the id and metadata from the picked file, compare with the kept one if the id is known, write the file and check its size, then the rows, then the cover. Reading for the reader checks the id again, as `read_book` does in the apps.
- [ ] **Step 3: After the first book is added,** ask the browser to keep the data (`navigator.storage.persist()`) without waiting for the answer: Firefox shows a question.
- [ ] **Step 4: Carry over the five kept books.** Today's ids are SHA-256, so each is added again from IndexedDB and gets the apps' id. Test `carries_over_books_places_titles_and_bookmarks`: title, author, place, last opened and marks arrive under the new id. Test `a_carry_over_that_stops_starts_again`: running it twice gives one of each. A book leaves the old store only after it is in the new one.
- [ ] **Step 5: PDF covers** are drawn by the page, as in the apps (`covers_to_render`, `save_cover`). Check with a PDF, a comic and an EPUB.
- [ ] **Step 6: Run the proof table's tests, answers and commands rows,** since `import_single` changed. **Commit** "Web: books and covers are kept in the browser".

### Task 7: The same screens, with what a browser lacks hidden

**Files:**

- Create: `src/platform/abilities.ts`, `src/web/commands.ts`, `src/web/commands.test.ts`, `src/web/screens.test.tsx`
- Modify: `src/main.tsx` (one `App` for all), `src/web/tauri-{core,event}.ts`, `src/settings/{categories.ts,SettingsView.tsx,AccountCategory.tsx}`, `src/sync/sync.ts`, and the 34 files that use `isAndroid`, only where "not Windows" is meant
- Delete: `src/web/{WebApp.tsx,backend.ts,instance.ts}` and their styles, after task 6 took over their data

**Interfaces:**

```ts
// src/platform/abilities.ts
export type Platform = "windows" | "android" | "web";
export const platform: Platform;
export interface Abilities {
  watchFolders: boolean;
  signIn: boolean;
  share: boolean;
  catalogs: boolean;
  websites: boolean;
  words: boolean;
  ownFonts: boolean;
  volumeKeys: boolean;
  closeToTray: boolean;
  updater: boolean;
  revealFile: boolean;
}
export const can: Abilities;

// src/web/commands.ts
export type Answer = "core" | "worker" | "page" | { hidden: string };
export const COMMANDS: Record<string, Answer>;
```

- [ ] **Step 1: Write the failing tests.** `every_command_has_an_answer` reads the names from `lib.rs` and from every `invoke("...")` in `src`, and lists those missing from `COMMANDS`. `no_web_screen_calls_a_hidden_command` opens the library, a book, each settings page, More info and My files as the web version. `on_an_android_phone_a_browser_is_web` sets Chrome's Android name.
- [ ] **Step 2: Implement `abilities.ts`.** `platform` comes from `__WEB__` first, then the browser's name. `isAndroid` becomes `platform === "android"`, so a phone's browser no longer calls Android code. Review each of the 34 files: a layout question about small or touch screens asks for that, not for Android.
- [ ] **Step 3: Hide on the web until its step:** Account and every sync line (step 4), Folders and Window and Share my library, Catalogs and Internet, word meanings, Add a font, Locate in a folder. `locate_book` stays: it asks for the file again.
- [ ] **Step 4: Words that differ.** An empty library says what Readmax is, with "Add books" and links to the apps and the privacy page. About says "Your books are only in this browser. Clearing its data removes them." Deleting a book says that the file goes too, because the browser's copy is the only one Readmax has.
- [ ] **Step 5: Check** that all existing page tests pass without edits to what they expect. **Commit** "Web: the library screens of the apps".

### Task 8: My files in a browser

**Files:**

- Create: `src-tauri/core/src/library/browser_files.rs`
- Modify: `src-tauri/web/src/commands.rs`, `src/library/files/{MyFiles,FileSheets}.tsx`, `src/web/{worker,files}.ts`

**Interfaces:**

- Produces: `list`, `new_folder`, `rename`, `move_items` and `delete_items` over `&Store`, with the answers of `my_files/ops.rs` (`Item`, `Outcome`). Those two types move to `library/models.rs`.
- Folders are only names: a file's folder is in its path in the database. Folders without books are a JSON list in the setting `browser_folders`.

- [ ] **Step 1: Write the failing tests,** the cases of `ops.rs` without a disk: rename a folder with books in it, a name that is taken, a move into itself, an empty folder that stays after a restart, `..` in a name, a delete that returns the ids whose files must go.
- [ ] **Step 2: Implement.** Rename and move change rows in one transaction and touch no file, so a crash cannot split them. "This browser" is the only place. "Save a copy" downloads a book. A delete asks first and says there is no Recycle Bin.
- [ ] **Step 3: Commit** "Web: My files".

This task can wait for a later release if the user wants the library sooner. My files is hidden until then.

### Task 9: Check it whole, and show the user

- [ ] **Step 1: The whole proof table,** the last row too: a Windows build and an APK with test identifiers.
- [ ] **Step 2: The web version by hand** in Chrome, Edge and Firefox, with made-up books of every format: add 50 at once, group, tag, sort, rename, custom cover, marks, bookmarks, search, settings, close the browser, open it again. Once more at phone width, and in a private window. The `scripted.epub` test again: with a real library behind the page, its script must still not run.
- [ ] **Step 3: The change-over.** Open today's live version, read two books and set a bookmark. Serve the new build at the same address and open it. Expected: both books, their places and the bookmark.
- [ ] **Step 4: Not testable here:** Safari and a real iPhone or Android phone. Say so in the changelog and ask the user to try their phone.
- [ ] **Step 5: Pictures for the user** at 390 and 1440 pixels: empty library, library, group, More info, reader, settings, second tab. **Wait for their OK.** The live page does not change before it.
- [ ] **Step 6: Docs:** DECISIONS, CHANGELOG, SECURITY, PENDING, and the "Working on the page" part of CLAUDE.md. A changed privacy page needs the user's approval of its words.
- [ ] **Step 7: Tell the main chat.** It gives the version number.

### Task 10: The main address opens Readmax

The user decided this on 2026-12-28 ("Open Readmax"). It starts only after task 9: the library works, and they have seen the pictures and said yes. Two publishes of the site, with the user's Google steps between them. `/privacy.html` never moves: the apps and Google point to it.

- [ ] **Step 1: Publish `/about/` beside the old page.** `site/about/index.html` takes the text of `site/index.html`, with links that work one folder down. `/` stays as it is. Expected: `/`, `/about/` and `/privacy.html` answer 200 without a redirect. `/about/` says what Readmax does and why it asks for Google Drive, and links to `https://readmax.shiroorkar.com/privacy.html`.
- [ ] **Step 2: Give the user the Google steps below,** checked again against Google's help that day. Do nothing in Google Cloud yourself.
- [ ] **Step 3: Wait** until the user says Google shows the new branding as published.
- [ ] **Step 4: Switch `/`.** `base` in `vite.config.ts` becomes `/`. `pages.yml` puts the web version at the top, then `site/` over it without its `index.html`, and fails if two files have the same name. `/app/` becomes a page of its own whose script file calls `location.replace("/" + location.search + location.hash)`, with a plain link for browsers without scripts.
- [ ] **Step 5: Check before publishing,** on a local server with both layouts: a library made at `/app/` is there at `/`, and `/app/?x=1#y` arrives as `/?x=1#y`. After publishing: `/`, `/about/`, `/privacy.html` and `/app/` answer 200, and an unknown address 404.
- [ ] **Step 6: Docs.** README, "Google sign-in setup", gets the new addresses and domain. Undo, if needed: publish the release before. `/about/` stays in that case too, because Google points to it.

#### The user's steps in Google Cloud

Every address below answers before you start, and the old ones go on redirecting to the site. So Google never points at a missing page. The names of buttons are from Google's help and our README, not from your console (assumed): if one differs, stop and send a picture.

1. Open [console.cloud.google.com](https://console.cloud.google.com), pick the project **Readmax**, then **Google Auth Platform**, **Branding**. Write down or photograph what is there now. README lists these old values:
   - Home page: `https://vaibhavshiroorkar.github.io/readmax/`
   - Privacy policy: `https://vaibhavshiroorkar.github.io/readmax/privacy.html`
   - Authorised domain: `vaibhavshiroorkar.github.io`
2. Prove that the new domain is yours, if Google has not seen it before: in [Search Console](https://search.google.com/search-console), with the same Google account, add the domain `shiroorkar.com`. It gives you a TXT record to add in Cloudflare, under DNS. Add only that record.
3. Back in **Branding**, under **Authorised domains**, **add** `shiroorkar.com`. Leave the old domain there for now.
4. Change the privacy policy to `https://readmax.shiroorkar.com/privacy.html`.
5. Change the home page to `https://readmax.shiroorkar.com/about/`. Not the main address: Google wants a page that describes the app.
6. Change nothing else, above all not the app name, the logo, the permissions or the clients. **Save**, then verify and publish the branding if Google offers it. This usually takes minutes. If a person at Google looks at it, 2 to 3 working days. The old details stay in force until then.
7. When Google shows the new branding as published, remove `vaibhavshiroorkar.github.io` from **Authorised domains** and save. If Google refuses because something still uses it, leave it and tell me.
8. Sign in once in Readmax on Windows and on the phone, to see that it still works. Then tell me, and I switch the main address.

## Spec coverage

| Spec, step 2                                        | Task         |
| --------------------------------------------------- | ------------ |
| Store in `src-tauri/core/`, thin wrappers           | 1, 2, 3      |
| Worker, storage, one tab                            | 5            |
| Many books, covers, places, five books carried over | 6            |
| Groups, tags, search, marks, favourites, settings   | 5 (calls), 7 |
| My files                                            | 8            |
| Abilities, hidden features, the test for gaps       | 7            |
| Website with each release                           | 4            |
| A look at the result                                | 9            |
| The front page (decided 2026-12-28)                 | 10           |
