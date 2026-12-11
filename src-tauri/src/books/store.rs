//! SQLite store for books and reading positions. M3 adds the library tables.

use super::models::{BookEntry, Locator, Position};
use rusqlite::{Connection, OptionalExtension, params};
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

    /// Records that a file was opened. A book seen before at another path (moved
    /// or renamed) keeps its id, title and position, and gets the new path.
    pub fn upsert_book(
        &self,
        hash: &str,
        path: &str,
        file_name: &str,
        now: i64,
    ) -> rusqlite::Result<BookEntry> {
        self.conn.execute(
            "INSERT INTO books (hash, path, file_name, last_opened) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(hash) DO UPDATE SET
                path = excluded.path,
                file_name = excluded.file_name,
                last_opened = excluded.last_opened",
            params![hash, path, file_name, now],
        )?;
        self.book(hash)?.ok_or(rusqlite::Error::QueryReturnedNoRows)
    }

    pub fn book(&self, hash: &str) -> rusqlite::Result<Option<BookEntry>> {
        self.conn
            .query_row(
                "SELECT hash, path, file_name, title, author, last_opened
                 FROM books WHERE hash = ?1",
                [hash],
                row_to_book,
            )
            .optional()
    }

    pub fn recent_books(&self, limit: u32) -> rusqlite::Result<Vec<BookEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT hash, path, file_name, title, author, last_opened
             FROM books ORDER BY last_opened DESC LIMIT ?1",
        )?;
        stmt.query_map([limit], row_to_book)?.collect()
    }

    pub fn touch_book(&self, hash: &str, now: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET last_opened = ?2 WHERE hash = ?1",
            params![hash, now],
        )?;
        Ok(())
    }

    pub fn set_book_meta(
        &self,
        hash: &str,
        title: Option<&str>,
        author: Option<&str>,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET title = ?2, author = ?3 WHERE hash = ?1",
            params![hash, title, author],
        )?;
        Ok(())
    }

    pub fn save_position(&self, hash: &str, locator: &Locator, now: i64) -> rusqlite::Result<()> {
        let json = serde_json::to_string(locator)
            .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
        self.conn.execute(
            "INSERT INTO positions (hash, locator, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(hash) DO UPDATE SET
                locator = excluded.locator, updated_at = excluded.updated_at",
            params![hash, json, now],
        )?;
        Ok(())
    }

    pub fn position(&self, hash: &str) -> rusqlite::Result<Option<Position>> {
        let row: Option<(String, i64)> = self
            .conn
            .query_row(
                "SELECT locator, updated_at FROM positions WHERE hash = ?1",
                [hash],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        row.map(|(json, updated_at)| {
            let locator = serde_json::from_str(&json).map_err(|e| {
                rusqlite::Error::FromSqlConversionFailure(
                    0,
                    rusqlite::types::Type::Text,
                    Box::new(e),
                )
            })?;
            Ok(Position {
                locator,
                updated_at,
            })
        })
        .transpose()
    }
}

fn row_to_book(row: &rusqlite::Row) -> rusqlite::Result<BookEntry> {
    Ok(BookEntry {
        hash: row.get(0)?,
        path: row.get(1)?,
        file_name: row.get(2)?,
        title: row.get(3)?,
        author: row.get(4)?,
        last_opened: row.get(5)?,
    })
}

fn migrate(conn: &Connection) -> rusqlite::Result<()> {
    let version: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let version = usize::try_from(version).map_err(|_| rusqlite::Error::InvalidQuery)?;
    if version > MIGRATIONS.len() {
        // A newer app wrote this database. Refuse rather than guess.
        return Err(rusqlite::Error::InvalidQuery);
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(version) {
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

    fn cfi(c: &str) -> Locator {
        Locator::Cfi {
            cfi: c.into(),
            fraction: 0.25,
            snippet: Some("It was a dark".into()),
        }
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
    fn moved_book_keeps_meta_and_position() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h1", "C:/a/book.epub", "book.epub", 1)
            .unwrap();
        s.set_book_meta("h1", Some("Title"), Some("Author"))
            .unwrap();
        s.save_position("h1", &cfi("epubcfi(/6/4)"), 2).unwrap();

        let moved = s
            .upsert_book("h1", "D:/b/renamed.epub", "renamed.epub", 3)
            .unwrap();
        assert_eq!(moved.path, "D:/b/renamed.epub");
        assert_eq!(moved.title.as_deref(), Some("Title"));
        assert_eq!(
            s.position("h1").unwrap().unwrap().locator,
            cfi("epubcfi(/6/4)")
        );
    }

    #[test]
    fn position_round_trips_both_kinds() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h", "p", "f", 1).unwrap();
        let page = Locator::Page {
            index: 41,
            total: 200,
            fraction: 0.205,
        };
        s.save_position("h", &page, 10).unwrap();
        assert_eq!(
            s.position("h").unwrap(),
            Some(Position {
                locator: page,
                updated_at: 10
            })
        );
        s.save_position("h", &cfi("x"), 11).unwrap();
        assert_eq!(s.position("h").unwrap().unwrap().updated_at, 11);
    }

    #[test]
    fn recent_books_newest_first() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("old", "p1", "f1", 1).unwrap();
        s.upsert_book("new", "p2", "f2", 5).unwrap();
        s.upsert_book("mid", "p3", "f3", 3).unwrap();
        let order: Vec<_> = s
            .recent_books(10)
            .unwrap()
            .into_iter()
            .map(|b| b.hash)
            .collect();
        assert_eq!(order, ["new", "mid", "old"]);
        s.touch_book("old", 9).unwrap();
        assert_eq!(s.recent_books(1).unwrap()[0].hash, "old");
    }

    #[test]
    fn unknown_book_has_no_position() {
        let s = Store::in_memory().unwrap();
        assert_eq!(s.position("nope").unwrap(), None);
        assert_eq!(s.book("nope").unwrap(), None);
    }
}
