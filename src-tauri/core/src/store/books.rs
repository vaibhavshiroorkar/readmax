//! Books, their files and reading positions.

use super::Store;
use crate::books::models::{BookEntry, Locator, Position, ReadMark};
use rusqlite::{OptionalExtension, Row, params};

/// One row per book. `path` is a present file if any, else the newest seen.
const BOOK_SELECT: &str = "
    SELECT b.hash,
        (SELECT path FROM files WHERE hash = b.hash ORDER BY missing, seen_at DESC LIMIT 1),
        b.title, b.author, b.format, b.series, b.series_index, b.series_source,
        b.page_count, b.cover_version, b.added_at, b.last_opened,
        (SELECT count(*) FROM files WHERE hash = b.hash AND missing = 0),
        json_extract(p.locator, '$.fraction'),
        (SELECT group_concat(shelf_id) FROM shelf_books WHERE hash = b.hash),
        (SELECT group_concat(tag, char(31)) FROM book_tags WHERE hash = b.hash),
        (SELECT name FROM files WHERE hash = b.hash ORDER BY missing, seen_at DESC LIMIT 1),
        b.custom_cover_version, b.custom_title, b.read_mark, b.favourite
    FROM books b LEFT JOIN positions p ON p.hash = b.hash";

impl Store {
    /// Records a file the user picked to add. A book seen before
    /// at another path (moved or renamed) keeps its id, title and position.
    pub fn upsert_book(
        &self,
        hash: &str,
        path: &str,
        format: &str,
        size: i64,
        mtime: i64,
        now: i64,
    ) -> rusqlite::Result<BookEntry> {
        self.ensure_book(hash, format, now)?;
        self.upsert_file(path, hash, None, size, mtime, now)?;
        self.book(hash)?.ok_or(rusqlite::Error::QueryReturnedNoRows)
    }

    /// Records the name a file's provider reports, for paths that hold none.
    pub fn set_file_name(&self, path: &str, name: &str) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE files SET name = ?2 WHERE path = ?1",
            params![path, name],
        )?;
        Ok(())
    }

    /// Adds a book row if the hash is new. Returns true when it was added.
    pub fn ensure_book(&self, hash: &str, format: &str, now: i64) -> rusqlite::Result<bool> {
        let added = self.conn.execute(
            "INSERT INTO books (hash, format, added_at, last_opened) VALUES (?1, ?2, ?3, 0)
             ON CONFLICT(hash) DO NOTHING",
            params![hash, format, now],
        )?;
        Ok(added > 0)
    }

    pub fn book(&self, hash: &str) -> rusqlite::Result<Option<BookEntry>> {
        self.conn
            .query_row(
                &format!("{BOOK_SELECT} WHERE b.hash = ?1"),
                [hash],
                row_to_book,
            )
            .optional()
    }

    pub fn recent_books(&self, limit: u32) -> rusqlite::Result<Vec<BookEntry>> {
        let mut stmt = self.conn.prepare(&format!(
            "{BOOK_SELECT} WHERE b.last_opened > 0 ORDER BY b.last_opened DESC LIMIT ?1"
        ))?;
        stmt.query_map([limit], row_to_book)?.collect()
    }

    /// Every book. Sorting and filtering happen in the page, which holds the
    /// list anyway; a few thousand rows is well under a megabyte.
    pub fn all_books(&self) -> rusqlite::Result<Vec<BookEntry>> {
        let mut stmt = self.conn.prepare(BOOK_SELECT)?;
        stmt.query_map([], row_to_book)?.collect()
    }

    /// Present paths for a book, newest seen first.
    pub fn present_paths(&self, hash: &str) -> rusqlite::Result<Vec<String>> {
        let mut stmt = self.conn.prepare(
            "SELECT path FROM files WHERE hash = ?1 AND missing = 0 ORDER BY seen_at DESC",
        )?;
        stmt.query_map([hash], |r| r.get(0))?.collect()
    }

    pub fn touch_book(&self, hash: &str, now: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET last_opened = ?2 WHERE hash = ?1",
            params![hash, now],
        )?;
        self.clear_to_read(hash)
    }

    /// Reading a book answers its To read mark. Finished stays: looking
    /// something up in a finished book must not unfinish it.
    fn clear_to_read(&self, hash: &str) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET read_mark = NULL WHERE hash = ?1 AND read_mark = ?2",
            params![hash, ReadMark::ToRead],
        )?;
        Ok(())
    }

    /// Marks the books by hand, all or none; None clears their marks. Never
    /// touches a reading place. Books not in the library are skipped.
    pub fn set_read_mark(
        &mut self,
        hashes: &[String],
        mark: Option<ReadMark>,
    ) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        for hash in hashes {
            tx.execute(
                "UPDATE books SET read_mark = ?2 WHERE hash = ?1",
                params![hash, mark],
            )?;
        }
        tx.commit()
    }

    /// Adds the books to the favourites or takes them out, all or none. Books
    /// not in the library are skipped.
    pub fn set_favourite(&mut self, hashes: &[String], favourite: bool) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        for hash in hashes {
            tx.execute(
                "UPDATE books SET favourite = ?2 WHERE hash = ?1",
                params![hash, favourite],
            )?;
        }
        tx.commit()
    }

    /// Title and author as the reader found them when opening the book.
    pub fn set_book_meta(
        &self,
        hash: &str,
        title: Option<&str>,
        author: Option<&str>,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET title = coalesce(?2, title), author = coalesce(?3, author)
             WHERE hash = ?1",
            params![hash, title, author],
        )?;
        Ok(())
    }

    /// Shows the book under `title` in place of its own. None or blank goes
    /// back to the book's own title. Fails for a book not in the library.
    pub fn set_custom_title(&self, hash: &str, title: Option<&str>) -> rusqlite::Result<()> {
        let title = title.map(str::trim).filter(|t| !t.is_empty());
        let changed = self.conn.execute(
            "UPDATE books SET custom_title = ?2 WHERE hash = ?1",
            params![hash, title],
        )?;
        if changed == 0 {
            return Err(rusqlite::Error::QueryReturnedNoRows);
        }
        Ok(())
    }

    pub fn save_position(&self, hash: &str, locator: &Locator, now: i64) -> rusqlite::Result<()> {
        let json = locator_to_json(locator)?;
        self.conn.execute(
            "INSERT INTO positions (hash, locator, updated_at, device) VALUES (?1, ?2, ?3, NULL)
             ON CONFLICT(hash) DO UPDATE SET
                locator = excluded.locator, updated_at = excluded.updated_at, device = NULL",
            params![hash, json, now],
        )?;
        // Again here: sync may bring the mark in just after the open.
        self.clear_to_read(hash)
    }

    pub fn position(&self, hash: &str) -> rusqlite::Result<Option<Position>> {
        let row: Option<(String, i64, Option<String>)> = self
            .conn
            .query_row(
                "SELECT locator, updated_at, device FROM positions WHERE hash = ?1",
                [hash],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        row.map(|(json, updated_at, device)| {
            Ok(Position {
                locator: locator_from_json(&json)?,
                updated_at,
                device,
            })
        })
        .transpose()
    }
}

/// A locator as the positions table stores it, in JSON.
pub(super) fn locator_from_json(json: &str) -> rusqlite::Result<Locator> {
    serde_json::from_str(json).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e))
    })
}

pub(super) fn locator_to_json(locator: &Locator) -> rusqlite::Result<String> {
    serde_json::to_string(locator).map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))
}

/// Lower-case extension of a path, or "" when it has none.
fn row_to_book(row: &Row) -> rusqlite::Result<BookEntry> {
    let path: Option<String> = row.get(1)?;
    let path = path.unwrap_or_default();
    // A URI's own last segment is the encoded document id, not a name, so a
    // name the provider gave wins.
    let stored_name: Option<String> = row.get(16)?;
    let file_name = stored_name.unwrap_or_else(|| {
        crate::library::source::logical(&path)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default()
    });
    let shelves: Option<String> = row.get(14)?;
    let tags: Option<String> = row.get(15)?;
    Ok(BookEntry {
        hash: row.get(0)?,
        path,
        file_name,
        title: row.get(2)?,
        custom_title: row.get(18)?,
        author: row.get(3)?,
        format: row.get(4)?,
        series: row.get(5)?,
        series_index: row.get(6)?,
        series_source: row.get(7)?,
        page_count: row.get(8)?,
        cover_version: row.get(9)?,
        custom_cover_version: row.get(17)?,
        added_at: row.get(10)?,
        last_opened: row.get(11)?,
        copies: row.get(12)?,
        progress: row.get(13)?,
        read_mark: row.get(19)?,
        favourite: row.get(20)?,
        shelves: shelves
            .map(|s| s.split(',').filter_map(|id| id.parse().ok()).collect())
            .unwrap_or_default(),
        tags: tags
            .map(|s| s.split('\u{1f}').map(str::to_owned).collect())
            .unwrap_or_default(),
    })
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
    fn moved_book_keeps_meta_and_position() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h1", "C:/a/book.epub", "epub", 10, 1, 1)
            .unwrap();
        s.touch_book("h1", 2).unwrap();
        s.set_book_meta("h1", Some("Title"), Some("Author"))
            .unwrap();
        s.save_position("h1", &cfi("epubcfi(/6/4)"), 2).unwrap();

        let moved = s
            .upsert_book("h1", "D:/b/renamed.epub", "epub", 10, 1, 3)
            .unwrap();
        assert_eq!(moved.file_name, "renamed.epub");
        assert_eq!(moved.title.as_deref(), Some("Title"));
        assert_eq!(moved.progress, Some(0.25));
        assert_eq!(moved.last_opened, 2);
        assert_eq!(
            s.position("h1").unwrap().unwrap().locator,
            cfi("epubcfi(/6/4)")
        );
    }

    #[test]
    fn a_renamed_book_shows_its_new_title_until_reset() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h", "C:/a/book.epub", "epub", 1, 1, 1)
            .unwrap();
        s.set_book_meta("h", Some("Own"), None).unwrap();

        s.set_custom_title("h", Some("  Mine  ")).unwrap();
        let b = s.book("h").unwrap().unwrap();
        assert_eq!(b.custom_title.as_deref(), Some("Mine"));
        assert_eq!(b.title.as_deref(), Some("Own"));

        // The reader and a rescan write the book's own title, never the
        // shown one; a moved file keeps it, since the key is the hash.
        s.set_book_meta("h", Some("Own 2"), None).unwrap();
        s.apply_meta(
            "h",
            &crate::store::ImportedMeta {
                title: Some("Own 3".into()),
                ..Default::default()
            },
        )
        .unwrap();
        let moved = s
            .upsert_book("h", "D:/b/moved.epub", "epub", 1, 1, 2)
            .unwrap();
        assert_eq!(moved.custom_title.as_deref(), Some("Mine"));
        assert_eq!(moved.title.as_deref(), Some("Own 3"));

        // Blank goes back to the book's own title, as does None.
        s.set_custom_title("h", Some("   ")).unwrap();
        assert_eq!(s.book("h").unwrap().unwrap().custom_title, None);
        s.set_custom_title("h", Some("Again")).unwrap();
        s.set_custom_title("h", None).unwrap();
        assert_eq!(s.book("h").unwrap().unwrap().custom_title, None);
    }

    #[test]
    fn renaming_a_book_not_in_the_library_fails() {
        let s = Store::in_memory().unwrap();
        assert!(matches!(
            s.set_custom_title("nope", Some("X")),
            Err(rusqlite::Error::QueryReturnedNoRows)
        ));
    }

    fn mark_of(s: &Store, hash: &str) -> Option<ReadMark> {
        s.book(hash).unwrap().unwrap().read_mark
    }

    #[test]
    fn marks_several_books_and_never_moves_a_reading_place() {
        let mut s = Store::in_memory().unwrap();
        for h in ["a", "b", "c"] {
            s.upsert_book(h, &format!("{h}.epub"), "epub", 1, 1, 1)
                .unwrap();
        }
        s.save_position("a", &cfi("x"), 5).unwrap();
        let before = s.position("a").unwrap();

        let both = ["a".to_owned(), "b".to_owned(), "gone".to_owned()];
        s.set_read_mark(&both, Some(ReadMark::Finished)).unwrap();
        assert_eq!(mark_of(&s, "a"), Some(ReadMark::Finished));
        assert_eq!(mark_of(&s, "b"), Some(ReadMark::Finished));
        assert_eq!(mark_of(&s, "c"), None);

        s.set_read_mark(&both, None).unwrap();
        assert_eq!(mark_of(&s, "a"), None);
        assert_eq!(s.position("a").unwrap(), before);
    }

    #[test]
    fn reading_clears_to_read_and_keeps_finished() {
        let mut s = Store::in_memory().unwrap();
        s.upsert_book("a", "a.epub", "epub", 1, 1, 1).unwrap();
        let a = ["a".to_owned()];

        s.set_read_mark(&a, Some(ReadMark::ToRead)).unwrap();
        s.touch_book("a", 2).unwrap();
        assert_eq!(mark_of(&s, "a"), None);

        s.set_read_mark(&a, Some(ReadMark::ToRead)).unwrap();
        s.save_position("a", &cfi("x"), 3).unwrap();
        assert_eq!(mark_of(&s, "a"), None);

        s.set_read_mark(&a, Some(ReadMark::Finished)).unwrap();
        s.touch_book("a", 4).unwrap();
        s.save_position("a", &cfi("y"), 5).unwrap();
        assert_eq!(mark_of(&s, "a"), Some(ReadMark::Finished));
    }

    fn is_favourite(s: &Store, hash: &str) -> bool {
        s.book(hash).unwrap().unwrap().favourite
    }

    #[test]
    fn favourites_several_books_and_takes_them_out() {
        let mut s = Store::in_memory().unwrap();
        for h in ["a", "b", "c"] {
            s.upsert_book(h, &format!("{h}.epub"), "epub", 1, 1, 1)
                .unwrap();
        }
        let both = ["a".to_owned(), "b".to_owned(), "gone".to_owned()];
        s.set_favourite(&both, true).unwrap();
        assert!(is_favourite(&s, "a") && is_favourite(&s, "b"));
        assert!(!is_favourite(&s, "c"));

        s.set_favourite(&["a".to_owned()], false).unwrap();
        assert!(!is_favourite(&s, "a") && is_favourite(&s, "b"));
    }

    #[test]
    fn reading_finishing_and_moving_a_book_keep_its_heart() {
        let mut s = Store::in_memory().unwrap();
        s.upsert_book("a", "C:/a.epub", "epub", 1, 1, 1).unwrap();
        let a = ["a".to_owned()];
        s.set_favourite(&a, true).unwrap();

        s.touch_book("a", 2).unwrap();
        s.save_position("a", &cfi("x"), 3).unwrap();
        s.set_read_mark(&a, Some(ReadMark::Finished)).unwrap();
        s.set_read_mark(&a, None).unwrap();
        s.upsert_book("a", "D:/b.epub", "epub", 1, 1, 4).unwrap();
        assert!(is_favourite(&s, "a"));
    }

    #[test]
    fn a_picked_file_shows_its_providers_name() {
        // Android's Downloads and Recent views hand back a URI whose last
        // segment is an id, not a name.
        let s = Store::in_memory().unwrap();
        let uri = "content://com.android.providers.downloads.documents/document/msf%3A42";
        s.upsert_book("h", uri, "cbz", 1, 1, 1).unwrap();
        assert_eq!(s.book("h").unwrap().unwrap().file_name, "msf:42");
        s.set_file_name(uri, "Loose Comic.cbz").unwrap();
        assert_eq!(s.book("h").unwrap().unwrap().file_name, "Loose Comic.cbz");
        // Book details lists the file by that name too.
        assert_eq!(
            s.files_of("h").unwrap()[0].name.as_deref(),
            Some("Loose Comic.cbz")
        );
    }

    #[test]
    fn reader_meta_does_not_erase_known_fields() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h", "p.epub", "epub", 1, 1, 1).unwrap();
        s.set_book_meta("h", Some("T"), Some("A")).unwrap();
        s.set_book_meta("h", None, None).unwrap();
        let b = s.book("h").unwrap().unwrap();
        assert_eq!(
            (b.title.as_deref(), b.author.as_deref()),
            (Some("T"), Some("A"))
        );
    }

    #[test]
    fn position_round_trips_both_kinds() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("h", "p.pdf", "pdf", 1, 1, 1).unwrap();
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
                updated_at: 10,
                device: None,
            })
        );
        s.save_position("h", &cfi("x"), 11).unwrap();
        assert_eq!(s.position("h").unwrap().unwrap().updated_at, 11);
    }

    #[test]
    fn recent_books_newest_first_and_skips_never_opened() {
        let s = Store::in_memory().unwrap();
        s.upsert_book("old", "p1.epub", "epub", 1, 1, 1).unwrap();
        s.upsert_book("new", "p2.epub", "epub", 1, 1, 5).unwrap();
        s.upsert_book("mid", "p3.epub", "epub", 1, 1, 3).unwrap();
        s.upsert_book("unread", "p4.epub", "epub", 1, 1, 9).unwrap();
        assert!(s.recent_books(10).unwrap().is_empty());
        s.touch_book("old", 1).unwrap();
        s.touch_book("new", 5).unwrap();
        s.touch_book("mid", 3).unwrap();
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
