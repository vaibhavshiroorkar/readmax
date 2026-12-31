//! SQLite store: books, where their files live, reading positions, and the
//! library (folders, shelves, tags, settings). One connection, behind a Mutex.

mod book_sync;
mod books;
mod failures;
mod groups;
mod library;
mod marks;
mod my_files;
#[cfg(desktop)]
mod share;
mod sync;
mod sync_library;
mod tiers;

pub use book_sync::{SyncLibrary, name_from_path};
pub use failures::{ExtraCopies, FailedFile, Failure};
pub use library::{FileState, ImportedMeta};
pub use marks::{Mark, MarksState};
pub use sync::{OwnPosition, SyncedPosition};
pub use sync_library::{LibraryChanges, LibraryState};
pub use tiers::{TierList, Tiers};

use rusqlite::Connection;
use std::path::Path;

/// Each entry upgrades the schema by one version (SQLite `user_version`).
const MIGRATIONS: &[&str] = &[
    // 1: books and positions.
    "CREATE TABLE books (
        hash        TEXT PRIMARY KEY,
        path        TEXT NOT NULL,
        file_name   TEXT NOT NULL,
        title       TEXT,
        author      TEXT,
        last_opened INTEGER NOT NULL
    );
    CREATE TABLE positions (
        hash       TEXT PRIMARY KEY REFERENCES books(hash) ON DELETE CASCADE,
        locator    TEXT NOT NULL,
        updated_at INTEGER NOT NULL
    );",
    // 2: the library. A book (content hash) can live at several paths, so paths
    // move to their own table. last_opened = 0 means never opened.
    "CREATE TABLE folders (
        id           INTEGER PRIMARY KEY,
        path         TEXT NOT NULL UNIQUE,
        added_at     INTEGER NOT NULL,
        last_scan_at INTEGER
    );
    CREATE TABLE files (
        path      TEXT PRIMARY KEY,
        hash      TEXT NOT NULL REFERENCES books(hash) ON DELETE CASCADE,
        folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
        size      INTEGER NOT NULL,
        mtime     INTEGER NOT NULL,
        missing   INTEGER NOT NULL DEFAULT 0,
        seen_at   INTEGER NOT NULL
    );
    CREATE INDEX files_by_hash ON files(hash);
    CREATE INDEX files_by_folder ON files(folder_id);
    -- v1 could hold two hashes at one path (a file changed in place). The path
    -- goes to the one opened last; SQLite takes bare columns from the max() row.
    -- The older book is left without a file, so it shows as missing.
    INSERT INTO files (path, hash, size, mtime, seen_at)
        SELECT path, hash, 0, 0, max(last_opened) FROM books GROUP BY path;
    ALTER TABLE books ADD COLUMN format TEXT NOT NULL DEFAULT '';
    -- The extension: rtrim strips everything after the last dot.
    UPDATE books SET format = lower(substr(path, length(rtrim(path, replace(path, '.', ''))) + 1));
    ALTER TABLE books DROP COLUMN path;
    ALTER TABLE books DROP COLUMN file_name;
    ALTER TABLE books ADD COLUMN series TEXT;
    ALTER TABLE books ADD COLUMN series_index REAL;
    ALTER TABLE books ADD COLUMN series_source TEXT;
    ALTER TABLE books ADD COLUMN page_count INTEGER;
    ALTER TABLE books ADD COLUMN cover_version INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE books ADD COLUMN meta_done INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE books ADD COLUMN added_at INTEGER NOT NULL DEFAULT 0;
    UPDATE books SET added_at = last_opened;
    CREATE TABLE shelves (
        id         INTEGER PRIMARY KEY,
        name       TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL
    );
    CREATE TABLE shelf_books (
        shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
        hash     TEXT NOT NULL REFERENCES books(hash) ON DELETE CASCADE,
        PRIMARY KEY (shelf_id, hash)
    );
    CREATE TABLE book_tags (
        hash TEXT NOT NULL REFERENCES books(hash) ON DELETE CASCADE,
        tag  TEXT NOT NULL,
        PRIMARY KEY (hash, tag)
    );
    -- Files the import read and rejected (a PDF with too few pages). Rescans skip
    -- them while size and modified time are unchanged; new rules clear the table.
    CREATE TABLE skipped_files (
        path      TEXT PRIMARY KEY,
        folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
        size      INTEGER NOT NULL,
        mtime     INTEGER NOT NULL,
        reason    TEXT NOT NULL
    );
    CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );",
    // 3: 0.4.5 reads covers from cover pages. Read again the EPUBs that got
    // none before, so the next scan finds their covers.
    "UPDATE books SET meta_done = 0 WHERE format = 'epub' AND cover_version = -1",
    // 4: the reader saved foliate's stand-in title for a comic without
    // ComicInfo, which is the file name with its extension ("sample.cbz").
    // No real title ends in its own format's extension.
    "UPDATE books SET title = NULL
     WHERE format <> '' AND lower(title) LIKE '%.' || format",
    // 5: the provider's name for a file whose path holds none (an Android
    // content URI ending in an id like msf:42). NULL when the path says it.
    "ALTER TABLE files ADD COLUMN name TEXT",
    // 6: keep deleted books out of scans and retry missing EPUB art.
    "CREATE TABLE deleted_books (hash TEXT PRIMARY KEY);
     UPDATE books SET meta_done = 0 WHERE format = 'epub' AND cover_version = -1",
    // 7: a custom cover survives cache eviction. Retry previously failed art.
    "ALTER TABLE books ADD COLUMN custom_cover_version INTEGER;
     UPDATE books SET cover_version = 0 WHERE format = 'pdf' AND cover_version < 0;
     UPDATE books SET cover_version = -2 WHERE format IN ('epub', 'cbz') AND cover_version = -1",
    // 8: loading the library looks up each book's groups by hash; the key
    // starts with shelf_id, so that lookup scanned the table once per book.
    "CREATE INDEX shelf_books_by_hash ON shelf_books(hash)",
    // 9: groups ordered by hand, among their siblings. NULL: never placed,
    // sorted by name after the placed ones.
    "ALTER TABLE shelves ADD COLUMN position INTEGER",
    // 10: sync. The device a position came from: NULL for this device, else
    // the id of the device whose page turn it was (src/store/sync.rs).
    "ALTER TABLE positions ADD COLUMN device TEXT",
    // 11: book sync. When a book was deleted, so a newer delete on another
    // device wins over an older add (0: before book sync, never travels), and
    // the books sync downloaded, with the folder it put them in, so a delete
    // from another device removes that copy (store/book_sync.rs).
    "ALTER TABLE deleted_books ADD COLUMN deleted_at INTEGER NOT NULL DEFAULT 0;
     CREATE TABLE synced_books (
         hash      TEXT PRIMARY KEY,
         folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE
     )",
    // 12: Rename. The title the user gave a book, shown in place of its own;
    // NULL shows the book's own. Scans and the reader write `title` only.
    "ALTER TABLE books ADD COLUMN custom_title TEXT",
    // 13: Library problems. A file that was not imported (path) or a book
    // that would not open (hash). hidden: the user cleared the row, which
    // holds while size and mtime stay the same (store/failures.rs).
    "CREATE TABLE failures (
         id        INTEGER PRIMARY KEY,
         path      TEXT UNIQUE,
         hash      TEXT UNIQUE REFERENCES books(hash) ON DELETE CASCADE,
         folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
         name      TEXT NOT NULL,
         message   TEXT NOT NULL,
         size      INTEGER NOT NULL DEFAULT 0,
         mtime     INTEGER NOT NULL DEFAULT 0,
         hidden    INTEGER NOT NULL DEFAULT 0,
         at        INTEGER NOT NULL
     )",
    // 14: a status set by hand, "toRead" or "finished", shown in place of the
    // one that comes from progress. NULL: none.
    "ALTER TABLE books ADD COLUMN read_mark TEXT",
    // 15: marks in books, bookmarks first (store/marks.rs). `hash` does not
    // point at `books`: a deleted book keeps its marks for when it comes back.
    "CREATE TABLE marks (
         id         TEXT PRIMARY KEY,
         hash       TEXT NOT NULL,
         kind       TEXT NOT NULL,
         locator    TEXT,
         chapter    TEXT,
         text       TEXT,
         created_at INTEGER NOT NULL,
         updated_at INTEGER NOT NULL,
         deleted    INTEGER NOT NULL DEFAULT 0
     );
     CREATE INDEX marks_by_hash ON marks(hash)",
    // 16: favourites, apart from the status: a finished book can be one.
    "ALTER TABLE books ADD COLUMN favourite INTEGER NOT NULL DEFAULT 0",
    // 17: tier lists. As with marks, an entry does not point at `books`: a
    // book that leaves the library stays in its lists. `rows` is JSON.
    "CREATE TABLE tier_lists (
         id         TEXT PRIMARY KEY,
         name       TEXT NOT NULL,
         rows       TEXT NOT NULL,
         created_at INTEGER NOT NULL
     );
     CREATE TABLE tier_books (
         list_id TEXT NOT NULL REFERENCES tier_lists(id) ON DELETE CASCADE,
         hash    TEXT NOT NULL,
         row     INTEGER,
         spot    INTEGER NOT NULL,
         title   TEXT NOT NULL,
         author  TEXT,
         PRIMARY KEY (list_id, hash)
     )",
];

pub struct Store {
    conn: Connection,
}

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        Self::open_with(path, Path::exists)
    }

    /// `open` where the database is not a plain file: `exists` says whether a
    /// backup is already there.
    pub fn open_with(path: &Path, exists: impl Fn(&Path) -> bool) -> rusqlite::Result<Self> {
        let conn = Connection::open(path)?;
        backup_before_upgrade(&conn, path, exists)?;
        Self::init(conn)
    }

    #[cfg(any(test, feature = "testing"))]
    pub fn in_memory() -> rusqlite::Result<Self> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(conn: Connection) -> rusqlite::Result<Self> {
        conn.pragma_update(None, "foreign_keys", true)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        migrate(&conn)?;
        Ok(Self { conn })
    }
}

/// Copies an existing database to `<name>.v<N>.bak` before a migration
/// changes its schema, so a bad upgrade can be undone by hand. A backup that
/// already exists is kept: it is the oldest copy of that version.
fn backup_before_upgrade(
    conn: &Connection,
    path: &Path,
    exists: impl Fn(&Path) -> bool,
) -> rusqlite::Result<()> {
    let version: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    if version == 0 || version >= MIGRATIONS.len() as i64 {
        return Ok(());
    }
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".v{version}.bak"));
    let backup = path.with_file_name(name);
    if exists(&backup) {
        return Ok(());
    }
    let target = backup
        .to_str()
        .ok_or(rusqlite::Error::InvalidPath(backup.clone()))?;
    // VACUUM INTO writes a consistent copy, including what is still in the WAL.
    conn.execute("VACUUM INTO ?1", [target])?;
    Ok(())
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    migrate_to(conn, MIGRATIONS.len())
}

fn migrate_to(conn: &Connection, target: usize) -> rusqlite::Result<()> {
    let version: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let version = usize::try_from(version).map_err(|_| rusqlite::Error::InvalidQuery)?;
    if version > MIGRATIONS.len() {
        // A newer app wrote this database. Refuse rather than guess.
        return Err(rusqlite::Error::InvalidQuery);
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().take(target).skip(version) {
        conn.execute_batch(&format!(
            "BEGIN; {sql}; PRAGMA user_version = {}; COMMIT;",
            i + 1
        ))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v3_rereads_epubs_that_got_no_cover() {
        let conn = Connection::open_in_memory().unwrap();
        migrate_to(&conn, 2).unwrap();
        conn.execute_batch(
            "INSERT INTO books (hash, last_opened, format, cover_version, meta_done)
             VALUES ('e', 0, 'epub', -1, 1),
                    ('c', 0, 'epub', 5, 1),
                    ('p', 0, 'pdf', -1, 1);",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let done = |h: &str| -> bool {
            conn.query_row("SELECT meta_done FROM books WHERE hash = ?1", [h], |r| {
                r.get(0)
            })
            .unwrap()
        };
        assert!(!done("e"));
        assert!(done("c"));
        assert!(done("p"));
    }

    /// The library loads every book with its groups. Without an index on
    /// `shelf_books(hash)` that lookup scanned the whole table once per book:
    /// 4.3 s with 5,000 grouped books (DECISIONS.md, "10,000 books").
    #[test]
    fn group_lookup_by_book_uses_an_index() {
        let store = Store::in_memory().unwrap();
        let plan: Vec<String> = store
            .conn
            .prepare("EXPLAIN QUERY PLAN SELECT group_concat(shelf_id) FROM shelf_books WHERE hash = 'h'")
            .unwrap()
            .query_map([], |r| r.get::<_, String>(3))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        let plan = plan.join(" | ");
        assert!(
            plan.contains("USING") && !plan.starts_with("SCAN"),
            "{plan}"
        );
    }

    #[test]
    fn migrations_run_once() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.db");
        Store::open(&path).unwrap();
        let store = Store::open(&path).unwrap(); // Second open must not re-run them.
        let v: i64 = store
            .conn
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(v as usize, MIGRATIONS.len());
    }

    #[test]
    fn v1_books_and_positions_survive_v2() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        migrate_to(&conn, 1).unwrap();
        conn.execute_batch(
            "INSERT INTO books VALUES ('h1', 'C:/b/Dune.EPUB', 'Dune.EPUB', 'Dune', 'Herbert', 7);
             INSERT INTO positions VALUES ('h1', '{\"kind\":\"page\",\"index\":3,\"total\":9,\"fraction\":0.3}', 8);",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let store = Store { conn };

        let book = store.book("h1").unwrap().unwrap();
        assert_eq!(book.path, "C:/b/Dune.EPUB");
        assert_eq!(book.file_name, "Dune.EPUB");
        assert_eq!(book.format, "epub");
        assert_eq!(book.title.as_deref(), Some("Dune"));
        assert_eq!(book.added_at, 7);
        assert_eq!(book.progress, Some(0.3));
        assert!(store.position("h1").unwrap().is_some());
    }

    #[test]
    fn upgrade_leaves_a_backup_of_the_old_schema() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("readmax.db");
        {
            let conn = Connection::open(&path).unwrap();
            migrate_to(&conn, 1).unwrap();
            conn.execute(
                "INSERT INTO books VALUES ('h1', 'C:/b.epub', 'b.epub', 'B', NULL, 1)",
                [],
            )
            .unwrap();
        }
        Store::open(&path).unwrap();
        let backup = Connection::open(dir.path().join("readmax.db.v1.bak")).unwrap();
        let v: i64 = backup
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        let n: i64 = backup
            .query_row("SELECT count(*) FROM books", [], |r| r.get(0))
            .unwrap();
        assert_eq!((v, n), (1, 1));
        // A fresh database has nothing to keep.
        Store::open(&dir.path().join("new.db")).unwrap();
        assert!(!dir.path().join("new.db.v0.bak").exists());
    }

    /// A browser keeps its database in a store of its own, where
    /// `Path::exists` never finds the backup. Copying over it fails there.
    #[test]
    fn an_old_backup_is_kept_when_only_the_caller_can_see_it() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("readmax.db");
        migrate_to(&Connection::open(&path).unwrap(), 1).unwrap();
        let backup = dir.path().join("readmax.db.v1.bak");
        let asked = std::cell::RefCell::new(Vec::new());
        Store::open_with(&path, |p| {
            asked.borrow_mut().push(p.to_owned());
            true
        })
        .unwrap();
        assert_eq!(asked.into_inner(), std::slice::from_ref(&backup));
        assert!(!backup.exists());
    }

    #[test]
    fn v4_clears_titles_that_are_only_a_file_name() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        migrate_to(&conn, 3).unwrap();
        conn.execute_batch(
            "INSERT INTO books (hash, title, last_opened, format)
                 VALUES ('a', 'sample.CBZ', 1, 'cbz'),
                        ('b', 'Dune', 1, 'epub'),
                        ('c', 'notes.pdf', 1, 'epub');",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let title = |h: &str| -> Option<String> {
            conn.query_row("SELECT title FROM books WHERE hash = ?1", [h], |r| r.get(0))
                .unwrap()
        };
        assert_eq!(title("a"), None);
        assert_eq!(title("b").as_deref(), Some("Dune"));
        // Only the book's own format counts.
        assert_eq!(title("c").as_deref(), Some("notes.pdf"));
    }

    #[test]
    fn v12_gives_existing_books_no_custom_title() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        migrate_to(&conn, 11).unwrap();
        conn.execute_batch(
            "INSERT INTO books (hash, title, last_opened, format) VALUES ('a', 'Dune', 1, 'epub');
             INSERT INTO files (path, hash, size, mtime, seen_at) VALUES ('C:/d.epub', 'a', 1, 1, 1);",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let store = Store { conn };
        let b = store.book("a").unwrap().unwrap();
        assert_eq!(b.title.as_deref(), Some("Dune"));
        assert_eq!(b.custom_title, None);
    }

    #[test]
    fn v13_keeps_every_book_place_and_file() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        migrate_to(&conn, 12).unwrap();
        for i in 0..10 {
            conn.execute_batch(&format!(
                "INSERT INTO books (hash, title, custom_title, last_opened, format)
                     VALUES ('h{i}', 'Book {i}', 'Mine {i}', {i}, 'epub');
                 INSERT INTO files (path, hash, size, mtime, seen_at)
                     VALUES ('C:/{i}.epub', 'h{i}', 1, 1, 1);
                 INSERT INTO positions (hash, locator, updated_at)
                     VALUES ('h{i}', '{{\"kind\":\"page\",\"index\":{i},\"total\":20,\"fraction\":0.5}}', 7);"
            ))
            .unwrap();
        }
        migrate(&conn).unwrap();
        let store = Store { conn };
        let books = store.all_books().unwrap();
        assert_eq!(books.len(), 10);
        for b in &books {
            assert_eq!(b.copies, 1);
            assert_eq!(b.progress, Some(0.5));
            assert!(b.custom_title.is_some());
            assert_eq!(store.position(&b.hash).unwrap().unwrap().updated_at, 7);
        }
        assert!(store.failures().unwrap().is_empty());
        assert!(store.extra_copies().unwrap().is_empty());
    }

    /// A 0.5.8 library file, opened as the update opens it: only the mark
    /// column is new, and sync sees the same library as before.
    #[test]
    fn v14_keeps_the_library_and_marks_no_book() {
        let dir = tempfile::tempdir().unwrap();
        let made = dir.path().join("made.db");
        {
            let conn = Connection::open(&made).unwrap();
            conn.pragma_update(None, "foreign_keys", true).unwrap();
            migrate_to(&conn, 13).unwrap();
            for i in 0..10 {
                conn.execute_batch(&format!(
                    "INSERT INTO books (hash, title, custom_title, last_opened, format)
                         VALUES ('h{i}', 'Book {i}', 'Mine {i}', {i}, 'epub');
                     INSERT INTO files (path, hash, size, mtime, seen_at)
                         VALUES ('C:/{i}.epub', 'h{i}', 1, 1, 1);
                     INSERT INTO book_tags (hash, tag) VALUES ('h{i}', 'later');
                     INSERT INTO positions (hash, locator, updated_at)
                         VALUES ('h{i}', '{{\"kind\":\"page\",\"index\":{i},\"total\":20,\"fraction\":0.5}}', {i});"
                ))
                .unwrap();
            }
            conn.execute_batch(
                "INSERT INTO shelves (id, name, created_at, position)
                     VALUES (1, 'Fiction', 1, 2), (2, 'Fiction/Fantasy', 1, NULL);
                 INSERT INTO shelf_books (shelf_id, hash) VALUES (1, 'h1'), (2, 'h2');
                 INSERT INTO settings (key, value) VALUES ('library_id', 'the-same-id');",
            )
            .unwrap();
        }
        let path = dir.path().join("readmax.db");
        std::fs::copy(&made, &path).unwrap();

        let store = Store::open(&path).unwrap();
        let books = store.all_books().unwrap();
        assert_eq!(books.len(), 10);
        for b in &books {
            assert_eq!(b.read_mark, None);
            assert_eq!((b.copies, b.progress), (1, Some(0.5)));
            assert_eq!(b.last_opened.to_string(), b.hash[1..]);
            let place = store.position(&b.hash).unwrap().unwrap();
            assert_eq!(place.updated_at, b.last_opened);
        }
        let state = store.library_state().unwrap();
        assert_eq!(state.library, "the-same-id");
        let groups: Vec<_> = state
            .groups
            .iter()
            .map(|g| (&*g.name, g.position))
            .collect();
        assert_eq!(groups, [("Fiction", Some(2)), ("Fiction/Fantasy", None)]);
        let members: Vec<_> = state
            .members
            .iter()
            .map(|m| (&*m.group, &*m.hash))
            .collect();
        assert_eq!(members, [("Fiction", "h1"), ("Fiction/Fantasy", "h2")]);
        assert_eq!((state.tags.len(), state.titles.len()), (10, 10));
        assert!(state.read_marks.is_empty());
        assert!(dir.path().join("readmax.db.v13.bak").exists());
    }

    /// Every table with its definition and all its rows, as text.
    fn dump(conn: &Connection) -> Vec<String> {
        let tables: Vec<(String, String)> = conn
            .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        let mut lines = Vec::new();
        for (name, sql) in tables {
            lines.push(format!("{name}: {sql}"));
            let mut stmt = conn
                .prepare(&format!("SELECT * FROM {name} ORDER BY rowid"))
                .unwrap();
            let columns = stmt.column_count();
            let mut rows = stmt.query([]).unwrap();
            while let Some(row) = rows.next().unwrap() {
                let values: Vec<_> = (0..columns).map(|i| row.get_ref(i).unwrap()).collect();
                lines.push(format!("{name}: {values:?}"));
            }
        }
        lines
    }

    /// A library as people have it, in a database at version 14 or later:
    /// books with files, tags, titles, places, marks, groups and a problem.
    fn fill_library(conn: &Connection) {
        for i in 0..10 {
            conn.execute_batch(&format!(
                "INSERT INTO books (hash, title, custom_title, last_opened, format)
                     VALUES ('h{i}', 'Book {i}', 'Mine {i}', {i}, 'epub');
                 INSERT INTO files (path, hash, size, mtime, seen_at)
                     VALUES ('C:/{i}.epub', 'h{i}', 1, 1, 1);
                 INSERT INTO book_tags (hash, tag) VALUES ('h{i}', 'later');
                 INSERT INTO positions (hash, locator, updated_at)
                     VALUES ('h{i}', '{{\"kind\":\"page\",\"index\":{i},\"total\":20,\"fraction\":0.5}}', {i});"
            ))
            .unwrap();
        }
        conn.execute_batch(
            "UPDATE books SET read_mark = 'toRead' WHERE hash = 'h3';
             UPDATE books SET read_mark = 'finished' WHERE hash = 'h4';
             INSERT INTO shelves (id, name, created_at, position)
                 VALUES (1, 'Fiction', 1, 2), (2, 'Fiction/Fantasy', 1, NULL);
             INSERT INTO shelf_books (shelf_id, hash) VALUES (1, 'h1'), (2, 'h2');
             INSERT INTO failures (hash, name, message, at)
                 VALUES ('h5', '5.epub', 'broken', 1);
             INSERT INTO settings (key, value) VALUES ('library_id', 'the-same-id');",
        )
        .unwrap();
    }

    /// A 0.5.9 library file, opened as the update opens it: every row of every
    /// table stays, and the new table is empty and ready.
    #[test]
    fn v15_keeps_every_row_and_adds_an_empty_table() {
        let dir = tempfile::tempdir().unwrap();
        let made = dir.path().join("made.db");
        let before = {
            let conn = Connection::open(&made).unwrap();
            conn.pragma_update(None, "foreign_keys", true).unwrap();
            migrate_to(&conn, 14).unwrap();
            fill_library(&conn);
            dump(&conn)
        };
        let path = dir.path().join("readmax.db");
        std::fs::copy(&made, &path).unwrap();

        // Compared at 15: later versions change `books` itself.
        let at_15 = Connection::open(&made).unwrap();
        migrate_to(&at_15, 15).unwrap();
        let (marks, kept): (Vec<_>, Vec<_>) = dump(&at_15)
            .into_iter()
            .partition(|line| line.starts_with("marks: "));
        assert_eq!(kept, before);
        assert_eq!(marks.len(), 1, "the table alone, without rows");

        let store = Store::open(&path).unwrap();
        let state = store.marks_state().unwrap();
        assert_eq!((state.books.len(), &*state.library), (10, "the-same-id"));
        let read: Vec<_> = store
            .library_state()
            .unwrap()
            .read_marks
            .into_iter()
            .map(|m| m.hash)
            .collect();
        assert_eq!(read, ["h3", "h4"]);

        let backup = Connection::open(dir.path().join("readmax.db.v14.bak")).unwrap();
        assert_eq!(dump(&backup), before);
    }

    /// A 0.5.15 library file, opened as the update opens it: every row of
    /// every table stays, and no book is a favourite yet.
    #[test]
    fn v16_keeps_every_row_and_makes_no_book_a_favourite() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("readmax.db");
        let before = {
            let conn = Connection::open(&path).unwrap();
            conn.pragma_update(None, "foreign_keys", true).unwrap();
            migrate_to(&conn, 15).unwrap();
            fill_library(&conn);
            conn.execute_batch(
                "INSERT INTO marks (id, hash, kind, locator, created_at, updated_at)
                     VALUES ('m1', 'h1', 'bookmark', '{}', 1, 1);",
            )
            .unwrap();
            dump(&conn)
        };

        // Compared at 16: later versions add tables of their own.
        let at_16 = dir.path().join("at-16.db");
        std::fs::copy(&path, &at_16).unwrap();
        let at_16 = Connection::open(&at_16).unwrap();
        migrate_to(&at_16, 16).unwrap();
        // The definition of `books` changes; each of its rows gains a 0.
        let is_definition = |line: &String| line.starts_with("books: CREATE");
        let expected: Vec<_> = before
            .iter()
            .filter(|line| !is_definition(line))
            .map(|line| match line.strip_suffix(']') {
                Some(row) if line.starts_with("books: ") => format!("{row}, Integer(0)]"),
                _ => line.clone(),
            })
            .collect();
        let after: Vec<_> = dump(&at_16)
            .into_iter()
            .filter(|line| !is_definition(line))
            .collect();
        assert_eq!(after, expected);
        let mut store = Store::open(&path).unwrap();
        assert!(store.library_state().unwrap().favourites.is_empty());

        // The heart is kept when the app starts again.
        store.set_favourite(&["h4".into()], true).unwrap();
        drop(store);
        let store = Store::open(&path).unwrap();
        assert_eq!(store.library_state().unwrap().favourites, ["h4"]);

        let backup = Connection::open(dir.path().join("readmax.db.v15.bak")).unwrap();
        assert_eq!(dump(&backup), before);
    }

    /// A 0.5.19 library file, opened as the update opens it: every row of
    /// every table stays, and there are two new tables without rows.
    #[test]
    fn v17_keeps_every_row_and_adds_two_empty_tables() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("readmax.db");
        let before = {
            let conn = Connection::open(&path).unwrap();
            conn.pragma_update(None, "foreign_keys", true).unwrap();
            migrate_to(&conn, 16).unwrap();
            fill_library(&conn);
            conn.execute_batch(
                "UPDATE books SET favourite = 1 WHERE hash = 'h6';
                 INSERT INTO marks (id, hash, kind, locator, created_at, updated_at)
                     VALUES ('m1', 'h1', 'bookmark', '{}', 1, 1);",
            )
            .unwrap();
            dump(&conn)
        };

        // Compared at 17: later versions may change these tables.
        let at_17 = dir.path().join("at-17.db");
        std::fs::copy(&path, &at_17).unwrap();
        let at_17 = Connection::open(&at_17).unwrap();
        migrate_to(&at_17, 17).unwrap();
        let (tiers, kept): (Vec<_>, Vec<_>) = dump(&at_17)
            .into_iter()
            .partition(|line| line.starts_with("tier_"));
        assert_eq!(kept, before);
        assert_eq!(tiers.len(), 2, "the tables alone, without rows");

        let mut store = Store::open(&path).unwrap();
        assert_eq!(store.library_state().unwrap().favourites, ["h6"]);
        assert_eq!(store.tiers().unwrap(), Tiers::default());

        // A list is kept when the app starts again.
        let list = store.create_tier_list("Fantasy", 1).unwrap();
        store.add_to_tier_list(&list.id, &["h4".into()]).unwrap();
        let made = store.tiers().unwrap();
        drop(store);
        assert_eq!(Store::open(&path).unwrap().tiers().unwrap(), made);

        let backup = Connection::open(dir.path().join("readmax.db.v16.bak")).unwrap();
        assert_eq!(dump(&backup), before);
    }

    #[test]
    fn v2_keeps_the_newest_book_when_a_path_changed_content() {
        // In v1 a file regenerated in place got a new hash at the same path.
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", true).unwrap();
        migrate_to(&conn, 1).unwrap();
        conn.execute_batch(
            "INSERT INTO books VALUES ('old', 'C:/s/x.epub', 'x.epub', 'Old', NULL, 1);
             INSERT INTO books VALUES ('new', 'C:/s/x.epub', 'x.epub', 'New', NULL, 2);",
        )
        .unwrap();
        migrate(&conn).unwrap();
        let store = Store { conn };
        assert_eq!(store.book("new").unwrap().unwrap().copies, 1);
        assert_eq!(store.book("old").unwrap().unwrap().copies, 0);
    }
}
