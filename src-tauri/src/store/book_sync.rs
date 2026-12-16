//! The library as book sync sees it, and the main folder new books go to
//! (docs/superpowers/specs/2026-12-15-book-sync-design.md). The page decides
//! what to upload, download and delete; this keeps the records.

use super::Store;
use crate::library::models::Folder;
use rusqlite::{OptionalExtension, params};
use serde::Serialize;

const MAIN_FOLDER_KEY: &str = "main_folder";

/// A book this device has a present file for.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncBook {
    pub hash: String,
    pub title: Option<String>,
    pub author: Option<String>,
    pub format: String,
    /// Bytes of the file sync would upload.
    pub size: i64,
    /// That file: a path, or a content URI on Android.
    pub path: String,
    /// Its name, for the copy in Drive.
    pub name: String,
    /// Unix ms the book entered this library.
    pub added_at: i64,
}

/// A book deleted on this device since book sync exists.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncDeleted {
    pub hash: String,
    pub deleted_at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncLibrary {
    pub books: Vec<SyncBook>,
    pub deleted: Vec<SyncDeleted>,
}

/// The last segment of a path or URI, decoded: the file's name when the
/// files table has none of its own.
pub fn name_from_path(path: &str) -> String {
    let last = path.rsplit(['/', '\\']).next().unwrap_or(path);
    let decoded = percent_encoding::percent_decode_str(last).decode_utf8_lossy();
    // An Android document id ends in "<volume>:<dir>/<name>", encoded.
    decoded
        .rsplit(['/', ':'])
        .next()
        .unwrap_or(&decoded)
        .to_string()
}

impl Store {
    /// The folder new books go to: the one the user chose, else the first
    /// folder by path (where downloads went before there was a setting).
    pub fn main_folder(&self) -> rusqlite::Result<Option<Folder>> {
        if let Some(id) = self
            .setting(MAIN_FOLDER_KEY)?
            .and_then(|v| v.parse::<i64>().ok())
            && let Some(folder) = self.folder(id)?
        {
            return Ok(Some(folder));
        }
        Ok(self.folders()?.into_iter().next())
    }

    /// False when there is no such folder.
    pub fn set_main_folder(&self, id: i64) -> rusqlite::Result<bool> {
        if self.folder(id)?.is_none() {
            return Ok(false);
        }
        self.set_setting(MAIN_FOLDER_KEY, &id.to_string())?;
        Ok(true)
    }

    /// True once the user (or the move from the old download folder) chose.
    pub fn main_folder_chosen(&self) -> rusqlite::Result<bool> {
        Ok(self.setting(MAIN_FOLDER_KEY)?.is_some())
    }

    /// Every book with a present file, and the deletes book sync carries.
    /// A delete from before book sync (deleted_at 0) stays on this device.
    pub fn sync_library(&self) -> rusqlite::Result<SyncLibrary> {
        let mut stmt = self.conn.prepare(
            "SELECT b.hash, b.title, b.author, b.format, f.size, f.path, f.name, b.added_at
             FROM books b
             JOIN files f ON f.path = (
                 SELECT path FROM files WHERE hash = b.hash AND missing = 0
                 ORDER BY seen_at DESC LIMIT 1)
             ORDER BY b.hash",
        )?;
        let books = stmt
            .query_map([], |r| {
                let path: String = r.get(5)?;
                let name: Option<String> = r.get(6)?;
                Ok(SyncBook {
                    hash: r.get(0)?,
                    title: r.get(1)?,
                    author: r.get(2)?,
                    format: r.get(3)?,
                    size: r.get(4)?,
                    name: name.unwrap_or_else(|| name_from_path(&path)),
                    path,
                    added_at: r.get(7)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let mut stmt = self.conn.prepare(
            "SELECT hash, deleted_at FROM deleted_books WHERE deleted_at > 0 ORDER BY hash",
        )?;
        let deleted = stmt
            .query_map([], |r| {
                Ok(SyncDeleted {
                    hash: r.get(0)?,
                    deleted_at: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(SyncLibrary { books, deleted })
    }

    /// Notes a book sync downloaded into `folder_id`, so a delete from
    /// another device can remove that copy again.
    pub fn record_synced_book(&self, hash: &str, folder_id: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO synced_books (hash, folder_id) VALUES (?1, ?2)
             ON CONFLICT(hash) DO UPDATE SET folder_id = excluded.folder_id",
            params![hash, folder_id],
        )?;
        Ok(())
    }

    /// Applies a delete made on another device at `at`, unless this device
    /// added the book later. Returns the files sync had downloaded for it,
    /// which the caller removes from disk; files the user put in their own
    /// folders stay, as with a delete on this device. None: not deleted.
    pub fn apply_synced_delete(
        &mut self,
        hash: &str,
        at: i64,
    ) -> rusqlite::Result<Option<Vec<String>>> {
        let added: Option<i64> = self
            .conn
            .query_row("SELECT added_at FROM books WHERE hash = ?1", [hash], |r| {
                r.get(0)
            })
            .optional()?;
        match added {
            Some(added) if added < at => {}
            _ => return Ok(None),
        }
        let mut stmt = self.conn.prepare(
            "SELECT f.path FROM files f JOIN synced_books s ON s.hash = f.hash
             WHERE f.hash = ?1 AND f.folder_id = s.folder_id AND f.missing = 0",
        )?;
        let synced = stmt
            .query_map([hash], |r| r.get(0))?
            .collect::<rusqlite::Result<Vec<String>>>()?;
        drop(stmt);
        self.delete_book(hash, at)?;
        self.conn
            .execute("DELETE FROM synced_books WHERE hash = ?1", [hash])?;
        Ok(Some(synced))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> Store {
        Store::in_memory().unwrap()
    }

    #[test]
    fn main_folder_falls_back_to_the_first_by_path() {
        let s = store();
        assert_eq!(s.main_folder().unwrap(), None);
        let b = s.add_folder("C:/b", 1).unwrap();
        let a = s.add_folder("C:/a", 1).unwrap();
        assert_eq!(s.main_folder().unwrap().unwrap().id, a.id);
        assert!(!s.main_folder_chosen().unwrap());
        assert!(s.set_main_folder(b.id).unwrap());
        assert_eq!(s.main_folder().unwrap().unwrap().id, b.id);
        assert!(s.main_folder_chosen().unwrap());
    }

    #[test]
    fn a_removed_main_folder_hands_over_to_the_next() {
        let s = store();
        let a = s.add_folder("C:/a", 1).unwrap();
        let b = s.add_folder("C:/b", 1).unwrap();
        s.set_main_folder(b.id).unwrap();
        s.remove_folder(b.id).unwrap();
        assert_eq!(s.main_folder().unwrap().unwrap().id, a.id);
    }

    #[test]
    fn an_unknown_folder_is_refused() {
        assert!(!store().set_main_folder(42).unwrap());
    }

    #[test]
    fn the_library_lists_present_books_and_new_deletes() {
        let mut s = store();
        s.upsert_book("aa", "C:/a/One.epub", "epub", 100, 5, 2)
            .unwrap();
        s.upsert_book("bb", "C:/a/Two.pdf", "pdf", 200, 5, 3)
            .unwrap();
        s.upsert_book("cc", "C:/a/Old.pdf", "pdf", 300, 5, 4)
            .unwrap();
        s.delete_book("bb", 50).unwrap();
        // A delete from before book sync stays on this device.
        s.delete_book("cc", 0).unwrap();
        let lib = s.sync_library().unwrap();
        assert_eq!(lib.books.len(), 1);
        assert_eq!(lib.books[0].hash, "aa");
        assert_eq!(lib.books[0].name, "One.epub");
        assert_eq!(lib.books[0].size, 100);
        assert_eq!(
            lib.deleted,
            vec![SyncDeleted {
                hash: "bb".into(),
                deleted_at: 50
            }]
        );
    }

    #[test]
    fn an_android_uri_gives_its_file_name() {
        assert_eq!(
            name_from_path(
                "content://com.android.externalstorage.documents/tree/primary%3ABooks/document/primary%3ABooks%2FDune.epub"
            ),
            "Dune.epub"
        );
        assert_eq!(name_from_path("C:\\Books\\Dune.epub"), "Dune.epub");
    }

    #[test]
    fn a_newer_remote_delete_wins_and_names_the_synced_copy() {
        let mut s = store();
        let main = s.add_folder("C:/main", 1).unwrap();
        let own = s.add_folder("C:/own", 1).unwrap();
        s.ensure_book("aa", "epub", 10).unwrap();
        s.upsert_file("C:/own/Dune.epub", "aa", Some(own.id), 100, 5, 10)
            .unwrap();
        s.upsert_file("C:/main/Dune.epub", "aa", Some(main.id), 100, 5, 10)
            .unwrap();
        s.record_synced_book("aa", main.id).unwrap();
        let added = 10;

        assert_eq!(s.apply_synced_delete("aa", added - 1).unwrap(), None);
        assert!(s.book("aa").unwrap().is_some());

        let gone = s.apply_synced_delete("aa", added + 1).unwrap().unwrap();
        assert_eq!(gone, vec!["C:/main/Dune.epub".to_string()]);
        assert!(s.book("aa").unwrap().is_none());
        assert!(s.book_was_deleted("aa").unwrap());
        assert_eq!(s.sync_library().unwrap().deleted[0].deleted_at, added + 1);
    }

    #[test]
    fn a_delete_for_an_unknown_book_does_nothing() {
        assert_eq!(store().apply_synced_delete("zz", 9).unwrap(), None);
    }
}
