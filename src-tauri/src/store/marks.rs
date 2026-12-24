//! Marks in books: bookmarks now, highlights later (docs/superpowers/specs/
//! 2026-12-23-bookmarks-and-search-design.md). The page makes and merges
//! them; the store only keeps the newest copy of each. A removed mark stays
//! as a marker, so the removal reaches the other devices.

use super::Store;
use super::books::{locator_from_json, locator_to_json};
use crate::books::models::Locator;
use rusqlite::{Row, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mark {
    /// Random, the same on every device.
    pub id: String,
    pub hash: String,
    /// "bookmark".
    pub kind: String,
    /// None once deleted.
    pub locator: Option<Locator>,
    pub chapter: Option<String>,
    pub text: Option<String>,
    pub created_at: i64,
    /// Unix ms of the last change: the newest copy wins.
    pub updated_at: i64,
    pub deleted: bool,
}

/// What sync reads: every mark, the books this device has, and the
/// database's own id (`Store::library_id`).
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct MarksState {
    pub marks: Vec<Mark>,
    pub books: Vec<String>,
    pub library: String,
}

const MARK_SELECT: &str = "SELECT id, hash, kind, locator, chapter, text, created_at,
    updated_at, deleted FROM marks";

fn mark_from_row(r: &Row) -> rusqlite::Result<Mark> {
    let locator: Option<String> = r.get(3)?;
    Ok(Mark {
        id: r.get(0)?,
        hash: r.get(1)?,
        kind: r.get(2)?,
        locator: locator.as_deref().map(locator_from_json).transpose()?,
        chapter: r.get(4)?,
        text: r.get(5)?,
        created_at: r.get(6)?,
        updated_at: r.get(7)?,
        deleted: r.get(8)?,
    })
}

impl Store {
    /// A book's marks, without the removed ones.
    pub fn book_marks(&self, hash: &str) -> rusqlite::Result<Vec<Mark>> {
        let sql = format!("{MARK_SELECT} WHERE hash = ?1 AND NOT deleted ORDER BY id");
        self.conn
            .prepare(&sql)?
            .query_map([hash], mark_from_row)?
            .collect()
    }

    /// Stores each mark that is newer than the copy here, for books not in
    /// this library too: they show once the book comes. Returns the books
    /// whose marks changed. A tie keeps the copy here.
    pub fn save_marks(&self, marks: &[Mark]) -> rusqlite::Result<Vec<String>> {
        let tx = self.conn.unchecked_transaction()?;
        let mut changed = BTreeSet::new();
        {
            let mut stmt = tx.prepare(
                "INSERT INTO marks (id, hash, kind, locator, chapter, text, created_at,
                                    updated_at, deleted)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                 ON CONFLICT(id) DO UPDATE SET
                    hash = excluded.hash,
                    kind = excluded.kind,
                    locator = excluded.locator,
                    chapter = excluded.chapter,
                    text = excluded.text,
                    created_at = excluded.created_at,
                    updated_at = excluded.updated_at,
                    deleted = excluded.deleted
                 WHERE excluded.updated_at > marks.updated_at",
            )?;
            for m in marks {
                let locator = m.locator.as_ref().map(locator_to_json).transpose()?;
                let rows = stmt.execute(params![
                    m.id,
                    m.hash,
                    m.kind,
                    locator,
                    m.chapter,
                    m.text,
                    m.created_at,
                    m.updated_at,
                    m.deleted
                ])?;
                if rows > 0 {
                    changed.insert(m.hash.clone());
                }
            }
        }
        tx.commit()?;
        Ok(changed.into_iter().collect())
    }

    pub fn marks_state(&self) -> rusqlite::Result<MarksState> {
        let marks = self
            .conn
            .prepare(&format!("{MARK_SELECT} ORDER BY id"))?
            .query_map([], mark_from_row)?
            .collect::<rusqlite::Result<_>>()?;
        let books = self
            .conn
            .prepare("SELECT hash FROM books ORDER BY hash")?
            .query_map([], |r| r.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(MarksState {
            marks,
            books,
            library: self.library_id()?,
        })
    }

    /// Drops the markers of removed marks: joining another account, where a
    /// removal made before must not act.
    pub fn forget_deleted_marks(&self) -> rusqlite::Result<()> {
        self.conn.execute("DELETE FROM marks WHERE deleted", [])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::super::MIGRATIONS;
    use super::*;

    fn mark(id: &str, hash: &str, at: i64) -> Mark {
        Mark {
            id: id.into(),
            hash: hash.into(),
            kind: "bookmark".into(),
            locator: Some(Locator::Cfi {
                cfi: "epubcfi(/6/4!/4/2)".into(),
                fraction: 0.25,
                snippet: Some("Emma".into()),
            }),
            chapter: Some("Chapter 1".into()),
            text: Some("Emma".into()),
            created_at: 1,
            updated_at: at,
            deleted: false,
        }
    }

    fn removed(m: &Mark, at: i64) -> Mark {
        Mark {
            locator: None,
            chapter: None,
            text: None,
            updated_at: at,
            deleted: true,
            ..m.clone()
        }
    }

    /// The version is the position in the list. Version 14 is the reading
    /// status; a list in another order would skip a table on a device that
    /// already ran the other one.
    #[test]
    fn marks_are_schema_version_15() {
        assert!(MIGRATIONS[14].contains("CREATE TABLE marks"));
    }

    #[test]
    fn marks_come_back_as_saved_by_book() {
        let s = Store::in_memory().unwrap();
        let (a, b) = (mark("a", "h1", 10), mark("b", "h2", 10));
        assert_eq!(s.save_marks(&[a.clone(), b]).unwrap(), ["h1", "h2"]);
        assert_eq!(s.book_marks("h1").unwrap(), [a]);
        assert!(s.book_marks("other").unwrap().is_empty());
    }

    #[test]
    fn only_a_newer_copy_replaces_a_mark() {
        let s = Store::in_memory().unwrap();
        let a = mark("a", "h1", 10);
        s.save_marks(std::slice::from_ref(&a)).unwrap();
        assert!(s.save_marks(&[removed(&a, 9)]).unwrap().is_empty());
        assert!(s.save_marks(&[removed(&a, 10)]).unwrap().is_empty());
        assert_eq!(s.book_marks("h1").unwrap(), std::slice::from_ref(&a));
        assert_eq!(s.save_marks(&[removed(&a, 11)]).unwrap(), ["h1"]);
        assert!(s.book_marks("h1").unwrap().is_empty());
        assert_eq!(s.marks_state().unwrap().marks, [removed(&a, 11)]);
    }

    #[test]
    fn a_deleted_book_keeps_its_marks_for_when_it_comes_back() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h1", "C:/a.epub", "epub", 1, 1, 1).unwrap();
        s.save_marks(&[mark("a", "h1", 10)]).unwrap();
        assert_eq!(s.marks_state().unwrap().books, ["h1"]);
        s.conn.execute("DELETE FROM books", []).unwrap();
        assert!(s.marks_state().unwrap().books.is_empty());
        assert_eq!(s.book_marks("h1").unwrap().len(), 1);
    }

    #[test]
    fn forgetting_drops_only_the_markers() {
        let s = Store::in_memory().unwrap();
        let (a, b) = (mark("a", "h1", 10), mark("b", "h1", 10));
        s.save_marks(&[a.clone(), removed(&b, 20)]).unwrap();
        s.forget_deleted_marks().unwrap();
        assert_eq!(s.marks_state().unwrap().marks, [a]);
    }
}
