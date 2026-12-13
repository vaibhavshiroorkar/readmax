//! Library tables: watched folders, files, metadata from imports, shelves,
//! tags and settings.

use super::Store;
use crate::library::models::{FileEntry, Folder, Shelf};
use rusqlite::{OptionalExtension, params};
use std::collections::HashMap;

/// What the store knew about a file at the last scan.
#[derive(Debug, Clone, PartialEq)]
pub struct FileState {
    pub hash: String,
    pub size: i64,
    pub mtime: i64,
    pub missing: bool,
    /// False while the book's metadata still has to be read, so a rescan
    /// reads it even though the file did not change.
    pub meta_done: bool,
}

/// Metadata read from a book file during import.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ImportedMeta {
    pub title: Option<String>,
    pub author: Option<String>,
    pub series: Option<String>,
    pub series_index: Option<f64>,
    pub series_source: Option<&'static str>,
    pub page_count: Option<i64>,
}

impl Store {
    pub fn add_folder(&self, path: &str, now: i64) -> rusqlite::Result<Folder> {
        self.conn.execute(
            "INSERT INTO folders (path, added_at) VALUES (?1, ?2)",
            params![path, now],
        )?;
        let id = self.conn.last_insert_rowid();
        self.folder(id)?.ok_or(rusqlite::Error::QueryReturnedNoRows)
    }

    pub fn folders(&self) -> rusqlite::Result<Vec<Folder>> {
        let mut stmt = self
            .conn
            .prepare(&format!("{FOLDER_SELECT} ORDER BY f.path"))?;
        stmt.query_map([], row_to_folder)?.collect()
    }

    pub fn folder(&self, id: i64) -> rusqlite::Result<Option<Folder>> {
        self.conn
            .query_row(
                &format!("{FOLDER_SELECT} WHERE f.id = ?1"),
                [id],
                row_to_folder,
            )
            .optional()
    }

    /// Forgets the folder and its files. Books that then have no file and no
    /// user data (position, shelf, tag) go too.
    pub fn remove_folder(&self, id: i64) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM folders WHERE id = ?1", [id])?;
        self.prune_orphans()?;
        Ok(())
    }

    pub fn set_folder_scanned(&self, id: i64, now: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE folders SET last_scan_at = ?2 WHERE id = ?1",
            params![id, now],
        )?;
        Ok(())
    }

    /// Files recorded under a folder, by path.
    pub fn folder_files(&self, folder_id: i64) -> rusqlite::Result<HashMap<String, FileState>> {
        let mut stmt = self.conn.prepare(
            "SELECT f.path, f.hash, f.size, f.mtime, f.missing, b.meta_done
                 FROM files f JOIN books b ON b.hash = f.hash WHERE f.folder_id = ?1",
        )?;
        stmt.query_map([folder_id], |r| {
            Ok((
                r.get(0)?,
                FileState {
                    hash: r.get(1)?,
                    size: r.get(2)?,
                    mtime: r.get(3)?,
                    missing: r.get(4)?,
                    meta_done: r.get(5)?,
                },
            ))
        })?
        .collect()
    }

    /// Records a present file. A file first opened from the dialog and later
    /// found in a folder joins that folder.
    pub fn upsert_file(
        &self,
        path: &str,
        hash: &str,
        folder_id: Option<i64>,
        size: i64,
        mtime: i64,
        now: i64,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO files (path, hash, folder_id, size, mtime, missing, seen_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)
             ON CONFLICT(path) DO UPDATE SET
                hash = excluded.hash, size = excluded.size, mtime = excluded.mtime,
                missing = 0, seen_at = excluded.seen_at,
                folder_id = coalesce(excluded.folder_id, files.folder_id)",
            params![path, hash, folder_id, size, mtime, now],
        )?;
        Ok(())
    }

    pub fn set_file_missing(&self, path: &str, missing: bool) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE files SET missing = ?2 WHERE path = ?1",
            params![path, missing],
        )?;
        Ok(())
    }

    pub fn files_of(&self, hash: &str) -> rusqlite::Result<Vec<FileEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT path, folder_id, missing, name FROM files WHERE hash = ?1
             ORDER BY missing, path",
        )?;
        stmt.query_map([hash], |r| {
            Ok(FileEntry {
                path: r.get(0)?,
                folder_id: r.get(1)?,
                missing: r.get(2)?,
                name: r.get(3)?,
            })
        })?
        .collect()
    }

    /// Books opened on their own, outside any folder, whose metadata was
    /// never read: (hash, path, format).
    pub fn loose_books_needing_meta(&self) -> rusqlite::Result<Vec<(String, String, String)>> {
        let mut stmt = self.conn.prepare(
            "SELECT b.hash, f.path, b.format FROM books b JOIN files f ON f.hash = b.hash
             WHERE b.meta_done = 0 AND f.folder_id IS NULL AND f.missing = 0
             GROUP BY b.hash",
        )?;
        stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect()
    }

    #[cfg(test)]
    pub fn forget_meta(&self, hash: &str) -> rusqlite::Result<()> {
        self.conn
            .execute("UPDATE books SET meta_done = 0 WHERE hash = ?1", [hash])?;
        Ok(())
    }

    /// True until import metadata has been read for this book.
    pub fn needs_meta(&self, hash: &str) -> rusqlite::Result<bool> {
        let done: Option<bool> = self
            .conn
            .query_row("SELECT meta_done FROM books WHERE hash = ?1", [hash], |r| {
                r.get(0)
            })
            .optional()?;
        Ok(!done.unwrap_or(false))
    }

    /// Stores imported metadata. Known values survive a missing field, and a
    /// series the user set is never replaced by a guess.
    pub fn apply_meta(&self, hash: &str, meta: &ImportedMeta) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET
                title = coalesce(?2, title),
                author = coalesce(?3, author),
                page_count = coalesce(?4, page_count),
                meta_done = 1
             WHERE hash = ?1",
            params![hash, meta.title, meta.author, meta.page_count],
        )?;
        if meta.series_source.is_some() {
            self.conn.execute(
                "UPDATE books SET series = ?2, series_index = ?3, series_source = ?4
                 WHERE hash = ?1 AND coalesce(series_source, '') != 'user'",
                params![hash, meta.series, meta.series_index, meta.series_source],
            )?;
        }
        Ok(())
    }

    /// Sets or clears a guessed series (from file or folder names). Books whose
    /// series came from their metadata or from the user are left alone.
    pub fn set_guessed_series(
        &self,
        hash: &str,
        guess: Option<&crate::library::meta::SeriesInfo>,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET series = ?2, series_index = ?3, series_source = ?4
             WHERE hash = ?1 AND coalesce(series_source, 'filename') IN ('filename', 'folder')",
            params![
                hash,
                guess.map(|g| &g.name),
                guess.and_then(|g| g.index),
                guess.map(|g| g.source)
            ],
        )?;
        Ok(())
    }

    /// Files the import read and rejected, by path: (size, mtime).
    pub fn skipped_files(&self, folder_id: i64) -> rusqlite::Result<HashMap<String, (i64, i64)>> {
        let mut stmt = self
            .conn
            .prepare("SELECT path, size, mtime FROM skipped_files WHERE folder_id = ?1")?;
        stmt.query_map([folder_id], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?))))?
            .collect()
    }

    pub fn add_skipped_file(
        &self,
        path: &str,
        folder_id: i64,
        size: i64,
        mtime: i64,
        reason: &str,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO skipped_files (path, folder_id, size, mtime, reason)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(path) DO UPDATE SET folder_id = excluded.folder_id,
                size = excluded.size, mtime = excluded.mtime, reason = excluded.reason",
            params![path, folder_id, size, mtime, reason],
        )?;
        Ok(())
    }

    pub fn remove_skipped_file(&self, path: &str) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM skipped_files WHERE path = ?1", [path])?;
        Ok(())
    }

    /// New rules: every file gets judged again.
    pub fn clear_skipped_files(&self) -> rusqlite::Result<()> {
        self.conn.execute("DELETE FROM skipped_files", [])?;
        Ok(())
    }

    /// PDF books with a present file and no cover yet: the page renders these.
    pub fn pdfs_without_cover(&self) -> rusqlite::Result<Vec<String>> {
        let mut stmt = self.conn.prepare(
            "SELECT hash FROM books WHERE format = 'pdf' AND cover_version = 0
             AND EXISTS (SELECT 1 FROM files WHERE files.hash = books.hash AND missing = 0)",
        )?;
        stmt.query_map([], |r| r.get(0))?.collect()
    }

    /// The user's own series. None clears it and stops future guesses.
    pub fn set_series(
        &self,
        hash: &str,
        series: Option<&str>,
        index: Option<f64>,
    ) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET series = ?2, series_index = ?3, series_source = 'user'
             WHERE hash = ?1",
            params![hash, series, index],
        )?;
        Ok(())
    }

    /// version > 0: a cover is cached. -1: none could be made, do not retry.
    pub fn set_cover_version(&self, hash: &str, version: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE books SET cover_version = ?2 WHERE hash = ?1",
            params![hash, version],
        )?;
        Ok(())
    }

    /// Deletes books with no file and no user data. Returns how many.
    pub fn prune_orphans(&self) -> rusqlite::Result<usize> {
        self.conn.execute(
            "DELETE FROM books WHERE
                NOT EXISTS (SELECT 1 FROM files WHERE files.hash = books.hash)
                AND NOT EXISTS (SELECT 1 FROM positions WHERE positions.hash = books.hash)
                AND NOT EXISTS (SELECT 1 FROM shelf_books WHERE shelf_books.hash = books.hash)
                AND NOT EXISTS (SELECT 1 FROM book_tags WHERE book_tags.hash = books.hash)",
            [],
        )
    }

    /// Removes a book whose files are all missing, with its position, shelves
    /// and tags. Refuses while any copy is present.
    pub fn forget_book(&self, hash: &str) -> rusqlite::Result<bool> {
        let removed = self.conn.execute(
            "DELETE FROM books WHERE hash = ?1 AND NOT EXISTS
                (SELECT 1 FROM files WHERE files.hash = ?1 AND missing = 0)",
            [hash],
        )?;
        Ok(removed > 0)
    }

    pub fn create_shelf(&self, name: &str, now: i64) -> rusqlite::Result<Shelf> {
        self.conn.execute(
            "INSERT INTO shelves (name, created_at) VALUES (?1, ?2)",
            params![name, now],
        )?;
        Ok(Shelf {
            id: self.conn.last_insert_rowid(),
            name: name.to_owned(),
            created_at: now,
        })
    }

    pub fn rename_shelf(&self, id: i64, name: &str) -> rusqlite::Result<()> {
        self.conn.execute(
            "UPDATE shelves SET name = ?2 WHERE id = ?1",
            params![id, name],
        )?;
        Ok(())
    }

    pub fn delete_shelf(&self, id: i64) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM shelves WHERE id = ?1", [id])?;
        self.prune_orphans()?;
        Ok(())
    }

    pub fn shelves(&self) -> rusqlite::Result<Vec<Shelf>> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, name, created_at FROM shelves ORDER BY name COLLATE NOCASE")?;
        stmt.query_map([], |r| {
            Ok(Shelf {
                id: r.get(0)?,
                name: r.get(1)?,
                created_at: r.get(2)?,
            })
        })?
        .collect()
    }

    /// Adds and removes many books in one transaction, so a move never
    /// leaves a book in both groups or in neither. Removes first: moving into
    /// the group a book is already in keeps it there. Unknown hashes (a book a
    /// rescan just dropped) are skipped.
    pub fn change_shelves(
        &mut self,
        hashes: &[String],
        add: Option<i64>,
        remove: Option<i64>,
    ) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        for hash in hashes {
            if let Some(shelf) = remove {
                tx.execute(
                    "DELETE FROM shelf_books WHERE shelf_id = ?1 AND hash = ?2",
                    params![shelf, hash],
                )?;
            }
            if let Some(shelf) = add {
                tx.execute(
                    "INSERT OR IGNORE INTO shelf_books (shelf_id, hash)
                     SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM books WHERE hash = ?2)",
                    params![shelf, hash],
                )?;
            }
        }
        tx.commit()
    }

    pub fn set_on_shelf(&self, shelf_id: i64, hash: &str, on: bool) -> rusqlite::Result<()> {
        if on {
            self.conn.execute(
                "INSERT OR IGNORE INTO shelf_books (shelf_id, hash) VALUES (?1, ?2)",
                params![shelf_id, hash],
            )?;
        } else {
            self.conn.execute(
                "DELETE FROM shelf_books WHERE shelf_id = ?1 AND hash = ?2",
                params![shelf_id, hash],
            )?;
        }
        Ok(())
    }

    /// Replaces a book's tags. Tags are trimmed; empty and repeated ones dropped.
    pub fn set_tags(&mut self, hash: &str, tags: &[String]) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        tx.execute("DELETE FROM book_tags WHERE hash = ?1", [hash])?;
        for tag in tags.iter().map(|t| t.trim()).filter(|t| !t.is_empty()) {
            tx.execute(
                "INSERT OR IGNORE INTO book_tags (hash, tag) VALUES (?1, ?2)",
                params![hash, tag],
            )?;
        }
        tx.commit()
    }

    pub fn setting(&self, key: &str) -> rusqlite::Result<Option<String>> {
        self.conn
            .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| {
                r.get(0)
            })
            .optional()
    }

    pub fn set_setting(&self, key: &str, value: &str) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }
}

const FOLDER_SELECT: &str = "
    SELECT f.id, f.path, f.added_at, f.last_scan_at,
        (SELECT count(DISTINCT hash) FROM files WHERE folder_id = f.id AND missing = 0)
    FROM folders f";

fn row_to_folder(r: &rusqlite::Row) -> rusqlite::Result<Folder> {
    Ok(Folder {
        id: r.get(0)?,
        path: r.get(1)?,
        added_at: r.get(2)?,
        last_scan_at: r.get(3)?,
        books: r.get(4)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::books::models::Locator;

    fn store_with_folder() -> (Store, i64) {
        let s = Store::in_memory().unwrap();
        let f = s.add_folder("C:/Books", 1).unwrap();
        (s, f.id)
    }

    fn import(s: &Store, folder: i64, path: &str, hash: &str) {
        s.ensure_book(hash, "epub", 1).unwrap();
        s.upsert_file(path, hash, Some(folder), 100, 5, 1).unwrap();
    }

    #[test]
    fn same_content_in_two_places_is_one_book_with_two_copies() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/a/Dune.epub", "h");
        import(&s, f, "C:/Books/b/Dune (1).epub", "h");
        let books = s.all_books().unwrap();
        assert_eq!(books.len(), 1);
        assert_eq!(books[0].copies, 2);
        assert_eq!(s.files_of("h").unwrap().len(), 2);
        assert_eq!(s.folders().unwrap()[0].books, 1);
    }

    #[test]
    fn missing_files_are_flagged_not_dropped() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/x.epub", "h");
        s.set_file_missing("C:/Books/x.epub", true).unwrap();
        let b = s.book("h").unwrap().unwrap();
        assert_eq!(b.copies, 0);
        assert_eq!(b.path, "C:/Books/x.epub");
        // A present copy elsewhere wins the path.
        import(&s, f, "C:/Books/y.epub", "h");
        assert_eq!(s.book("h").unwrap().unwrap().path, "C:/Books/y.epub");
    }

    #[test]
    fn removing_a_folder_keeps_books_with_user_data() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/read.epub", "read");
        import(&s, f, "C:/Books/unread.epub", "unread");
        let page = Locator::Page {
            index: 1,
            total: 9,
            fraction: 0.1,
        };
        s.save_position("read", &page, 2).unwrap();
        s.remove_folder(f).unwrap();
        let left: Vec<_> = s.all_books().unwrap().into_iter().map(|b| b.hash).collect();
        assert_eq!(left, ["read"]);
        assert_eq!(s.book("read").unwrap().unwrap().copies, 0);
    }

    #[test]
    fn forget_refuses_present_books() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/x.epub", "h");
        assert!(!s.forget_book("h").unwrap());
        s.set_file_missing("C:/Books/x.epub", true).unwrap();
        assert!(s.forget_book("h").unwrap());
        assert!(s.book("h").unwrap().is_none());
    }

    #[test]
    fn rescan_guess_never_replaces_the_users_series() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/x.epub", "h");
        let guess = ImportedMeta {
            title: Some("Book".into()),
            series: Some("Guess".into()),
            series_index: Some(1.0),
            series_source: Some("filename"),
            ..Default::default()
        };
        s.apply_meta("h", &guess).unwrap();
        assert_eq!(
            s.book("h").unwrap().unwrap().series.as_deref(),
            Some("Guess")
        );
        assert!(!s.needs_meta("h").unwrap());

        s.set_series("h", Some("Mine"), Some(2.0)).unwrap();
        s.apply_meta("h", &guess).unwrap();
        let b = s.book("h").unwrap().unwrap();
        assert_eq!(b.series.as_deref(), Some("Mine"));
        assert_eq!(b.series_source.as_deref(), Some("user"));
        assert_eq!(b.title.as_deref(), Some("Book"));
    }

    #[test]
    fn guesses_change_only_guessed_series() {
        use crate::library::meta::SeriesInfo;
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/a.cbz", "a");
        import(&s, f, "C:/Books/b.cbz", "b");
        let guess = SeriesInfo {
            name: "Saga".into(),
            index: Some(2.0),
            source: "filename",
        };
        s.set_guessed_series("a", Some(&guess)).unwrap();
        assert_eq!(
            s.book("a").unwrap().unwrap().series.as_deref(),
            Some("Saga")
        );
        s.set_guessed_series("a", None).unwrap();
        assert_eq!(s.book("a").unwrap().unwrap().series, None);

        let embedded = ImportedMeta {
            series: Some("Real".into()),
            series_source: Some("comicinfo"),
            ..Default::default()
        };
        s.apply_meta("b", &embedded).unwrap();
        s.set_guessed_series("b", Some(&guess)).unwrap();
        assert_eq!(
            s.book("b").unwrap().unwrap().series.as_deref(),
            Some("Real")
        );
    }

    #[test]
    fn shelves_and_tags_show_on_the_book() {
        let (mut s, f) = store_with_folder();
        import(&s, f, "C:/Books/x.epub", "h");
        let shelf = s.create_shelf("Favourites", 1).unwrap();
        s.set_on_shelf(shelf.id, "h", true).unwrap();
        s.set_tags(
            "h",
            &[
                " sci-fi ".into(),
                "".into(),
                "classic".into(),
                "sci-fi".into(),
            ],
        )
        .unwrap();
        let b = s.book("h").unwrap().unwrap();
        assert_eq!(b.shelves, [shelf.id]);
        let mut tags = b.tags.clone();
        tags.sort();
        assert_eq!(tags, ["classic", "sci-fi"]);

        s.set_on_shelf(shelf.id, "h", false).unwrap();
        s.delete_shelf(shelf.id).unwrap();
        assert!(s.book("h").unwrap().unwrap().shelves.is_empty());
    }

    #[test]
    fn moves_many_books_between_shelves_at_once() {
        let (mut s, f) = store_with_folder();
        import(&s, f, "C:/Books/1.epub", "h1");
        import(&s, f, "C:/Books/2.epub", "h2");
        let a = s.create_shelf("A", 1).unwrap();
        let b = s.create_shelf("B", 1).unwrap();
        let on = |s: &Store, h: &str| s.book(h).unwrap().unwrap().shelves;
        let both = ["h1".to_owned(), "h2".to_owned()];
        s.change_shelves(&both, Some(a.id), None).unwrap();

        // A hash the library no longer has is skipped, not an error.
        let with_gone = ["h1".to_owned(), "h2".to_owned(), "gone".to_owned()];
        s.change_shelves(&with_gone, Some(b.id), Some(a.id))
            .unwrap();
        assert_eq!(on(&s, "h1"), [b.id]);
        assert_eq!(on(&s, "h2"), [b.id]);

        // Moving into the group a book is already in keeps it there.
        s.change_shelves(&["h1".to_owned()], Some(b.id), Some(b.id))
            .unwrap();
        assert_eq!(on(&s, "h1"), [b.id]);

        s.change_shelves(&["h2".to_owned()], None, Some(b.id))
            .unwrap();
        assert!(on(&s, "h2").is_empty());
    }

    #[test]
    fn folder_files_reports_what_the_last_scan_saw() {
        let (s, f) = store_with_folder();
        import(&s, f, "C:/Books/x.epub", "h");
        let files = s.folder_files(f).unwrap();
        assert_eq!(
            files["C:/Books/x.epub"],
            FileState {
                hash: "h".into(),
                size: 100,
                mtime: 5,
                missing: false,
                meta_done: false,
            }
        );
    }

    #[test]
    fn settings_round_trip() {
        let s = Store::in_memory().unwrap();
        assert_eq!(s.setting("rules").unwrap(), None);
        s.set_setting("rules", "{}").unwrap();
        s.set_setting("rules", "{\"a\":1}").unwrap();
        assert_eq!(s.setting("rules").unwrap().as_deref(), Some("{\"a\":1}"));
    }
}
