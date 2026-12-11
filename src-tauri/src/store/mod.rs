//! SQLite store: books, where their files live, reading positions, and the
//! library (folders, shelves, tags, settings). One connection, behind a Mutex.

mod books;
mod library;

pub use library::{FileState, ImportedMeta};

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
    INSERT INTO files (path, hash, size, mtime, seen_at)
        SELECT path, hash, 0, 0, last_opened FROM books;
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
];

pub struct Store {
    conn: Connection,
}

impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        Self::init(Connection::open(path)?)
    }

    #[cfg(test)]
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
}
