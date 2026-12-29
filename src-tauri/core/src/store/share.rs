//! Queries for Share my library: the books in a shared folder, and the file
//! behind a book id. Paths come from here, never from a request URL.

use super::Store;
use crate::books::models::SharedBook;
use rusqlite::{OptionalExtension, params};

impl Store {
    /// Books with a present file in `folder_id`, by title.
    pub fn shared_books(&self, folder_id: i64) -> rusqlite::Result<Vec<SharedBook>> {
        let mut q = self.conn.prepare(
            "SELECT b.hash, COALESCE(b.custom_title, b.title, f.name, f.path), b.author,
                    COALESCE(f.name, f.path)
             FROM books b JOIN files f ON f.hash = b.hash
             WHERE f.folder_id = ?1 AND f.missing = 0
             GROUP BY b.hash ORDER BY 2 COLLATE NOCASE",
        )?;
        let rows = q.query_map(params![folder_id], |r| {
            let path: String = r.get(3)?;
            let file_name = path.rsplit(['/', '\\']).next().unwrap_or(&path).to_string();
            let title: String = r.get(1)?;
            Ok(SharedBook {
                hash: r.get(0)?,
                title: title
                    .rsplit(['/', '\\'])
                    .next()
                    .unwrap_or(&title)
                    .to_string(),
                author: r.get(2)?,
                file_name,
            })
        })?;
        rows.collect()
    }

    /// A present file of `hash` inside one of `folders`, if there is one.
    pub fn shared_file(&self, hash: &str, folders: &[i64]) -> rusqlite::Result<Option<String>> {
        for folder in folders {
            let path = self
                .conn
                .query_row(
                    "SELECT path FROM files WHERE hash = ?1 AND folder_id = ?2 AND missing = 0 LIMIT 1",
                    params![hash, folder],
                    |r| r.get(0),
                )
                .optional()?;
            if path.is_some() {
                return Ok(path);
            }
        }
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (Store, i64, i64) {
        let s = Store::in_memory().unwrap();
        let shared = s.add_folder("C:/Shared", 1).unwrap().id;
        let private = s.add_folder("C:/Private", 1).unwrap().id;
        s.ensure_book("h1", "epub", 1).unwrap();
        s.upsert_file("C:/Shared/Dune.epub", "h1", Some(shared), 1, 1, 1)
            .unwrap();
        s.ensure_book("h2", "pdf", 1).unwrap();
        s.upsert_file("C:/Private/Diary.pdf", "h2", Some(private), 1, 1, 1)
            .unwrap();
        (s, shared, private)
    }

    #[test]
    fn lists_books_of_a_folder() {
        let (s, shared, _) = store();
        let books = s.shared_books(shared).unwrap();
        assert_eq!(books.len(), 1);
        assert_eq!(books[0].hash, "h1");
        assert_eq!(books[0].title, "Dune.epub");
        assert_eq!(books[0].file_name, "Dune.epub");
    }

    #[test]
    fn a_renamed_book_is_shared_by_its_new_title() {
        let (s, shared, _) = store();
        s.set_book_meta("h1", Some("Dune"), None).unwrap();
        s.set_custom_title("h1", Some("Dune (my copy)")).unwrap();
        assert_eq!(s.shared_books(shared).unwrap()[0].title, "Dune (my copy)");
    }

    #[test]
    fn serves_no_file_outside_the_shared_folders() {
        let (s, shared, _) = store();
        assert_eq!(
            s.shared_file("h1", &[shared]).unwrap().as_deref(),
            Some("C:/Shared/Dune.epub")
        );
        assert_eq!(s.shared_file("h2", &[shared]).unwrap(), None);
        assert_eq!(s.shared_file("../h2", &[shared]).unwrap(), None);
    }

    #[test]
    fn skips_missing_files() {
        let (s, shared, _) = store();
        s.set_file_missing("C:/Shared/Dune.epub", true).unwrap();
        assert_eq!(s.shared_file("h1", &[shared]).unwrap(), None);
        assert!(s.shared_books(shared).unwrap().is_empty());
    }
}
