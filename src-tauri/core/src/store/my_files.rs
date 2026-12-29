//! The library's records after My files changes the disk. Readmax writes
//! them at once, so a renamed book never shows as missing while the watcher
//! (or, on Android, the next scan) catches up.

use super::Store;
use rusqlite::params;
use std::collections::HashMap;

impl Store {
    /// The size of each folder's present book files, by folder id.
    pub fn folder_bytes(&self) -> rusqlite::Result<HashMap<i64, i64>> {
        let mut stmt = self.conn.prepare(
            "SELECT folder_id, SUM(size) FROM files
             WHERE missing = 0 AND folder_id IS NOT NULL GROUP BY folder_id",
        )?;
        stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect()
    }

    /// Files renamed or moved by My files: each `(old, new)` path keeps its
    /// book, now in folder `to`. A synced copy that moved from `from` keeps
    /// its sync record, so a delete from another device still removes it.
    pub fn repath_files(
        &mut self,
        moves: &[(String, String)],
        from: i64,
        to: i64,
    ) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        for (old, new) in moves {
            // A row left at the new path by an earlier file there is stale.
            tx.execute("DELETE FROM files WHERE path = ?1", [new])?;
            tx.execute(
                "UPDATE files SET path = ?2, folder_id = ?3 WHERE path = ?1",
                params![old, new, to],
            )?;
            tx.execute(
                "UPDATE synced_books SET folder_id = ?2
                 WHERE folder_id = ?3 AND hash = (SELECT hash FROM files WHERE path = ?1)",
                params![new, to, from],
            )?;
        }
        tx.commit()
    }

    /// Drops one path's record, for a file Readmax itself took away again.
    pub fn forget_path(&self, path: &str) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM files WHERE path = ?1", [path])?;
        Ok(())
    }

    /// Files My files deleted from the disk. A book left with no present
    /// copy is deleted from the library as Readmax's Delete does, so book
    /// sync deletes it on the other devices too. Returns those books.
    pub fn forget_files(&mut self, paths: &[String], now: i64) -> rusqlite::Result<Vec<String>> {
        let tx = self.conn.transaction()?;
        let mut hashes: Vec<String> = Vec::new();
        for path in paths {
            let hash: Option<String> = tx
                .query_row("SELECT hash FROM files WHERE path = ?1", [path], |r| {
                    r.get(0)
                })
                .ok();
            tx.execute("DELETE FROM files WHERE path = ?1", [path])?;
            if let Some(hash) = hash
                && !hashes.contains(&hash)
            {
                hashes.push(hash);
            }
        }
        let mut gone = Vec::new();
        for hash in hashes {
            let left: bool = tx.query_row(
                "SELECT EXISTS (SELECT 1 FROM files WHERE hash = ?1 AND missing = 0)",
                [&hash],
                |r| r.get(0),
            )?;
            if left {
                continue;
            }
            tx.execute(
                "INSERT INTO deleted_books (hash, deleted_at) VALUES (?1, ?2)
                 ON CONFLICT(hash) DO UPDATE SET deleted_at = excluded.deleted_at",
                params![hash, now],
            )?;
            tx.execute("DELETE FROM books WHERE hash = ?1", [&hash])?;
            gone.push(hash);
        }
        tx.commit()?;
        Ok(gone)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (Store, i64, i64) {
        let s = Store::in_memory().unwrap();
        let a = s.add_folder("C:/Books", 1).unwrap().id;
        let b = s.add_folder("D:/Comics", 1).unwrap().id;
        (s, a, b)
    }

    fn import(s: &Store, folder: i64, path: &str, hash: &str) {
        s.ensure_book(hash, "epub", 1).unwrap();
        s.upsert_file(path, hash, Some(folder), 100, 5, 1).unwrap();
    }

    #[test]
    fn a_renamed_file_keeps_its_book_and_is_not_missing() {
        let (mut s, a, _) = store();
        import(&s, a, "C:/Books/Dune.epub", "h");
        s.repath_files(
            &[(
                "C:/Books/Dune.epub".into(),
                "C:/Books/Dune 1965.epub".into(),
            )],
            a,
            a,
        )
        .unwrap();
        let files = s.files_of("h").unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].path, "C:/Books/Dune 1965.epub");
        assert!(!files[0].missing);
        assert_eq!(s.book("h").unwrap().unwrap().copies, 1);
    }

    #[test]
    fn a_move_to_another_folder_takes_the_sync_record_along() {
        let (mut s, a, b) = store();
        import(&s, a, "C:/Books/Dune.epub", "h");
        s.record_synced_book("h", a).unwrap();
        s.repath_files(
            &[("C:/Books/Dune.epub".into(), "D:/Comics/Dune.epub".into())],
            a,
            b,
        )
        .unwrap();
        assert_eq!(s.files_of("h").unwrap()[0].folder_id, Some(b));
        assert_eq!(s.folders().unwrap()[1].books, 1);
        // A delete from another device still finds the synced copy.
        let synced = s.apply_synced_delete("h", 10).unwrap().unwrap();
        assert_eq!(synced, vec!["D:/Comics/Dune.epub".to_string()]);
    }

    #[test]
    fn a_stale_row_at_the_new_path_gives_way() {
        let (mut s, a, _) = store();
        import(&s, a, "C:/Books/Old.epub", "old");
        s.set_file_missing("C:/Books/Old.epub", true).unwrap();
        import(&s, a, "C:/Books/Dune.epub", "h");
        s.repath_files(
            &[("C:/Books/Dune.epub".into(), "C:/Books/Old.epub".into())],
            a,
            a,
        )
        .unwrap();
        assert_eq!(s.files_of("h").unwrap()[0].path, "C:/Books/Old.epub");
        assert!(s.files_of("old").unwrap().is_empty());
    }

    #[test]
    fn folder_sizes_count_present_files() {
        let (s, a, b) = store();
        import(&s, a, "C:/Books/Dune.epub", "h");
        import(&s, a, "C:/Books/Gone.epub", "g");
        s.set_file_missing("C:/Books/Gone.epub", true).unwrap();
        let bytes = s.folder_bytes().unwrap();
        assert_eq!(bytes.get(&a), Some(&100));
        assert_eq!(bytes.get(&b), None);
    }

    #[test]
    fn deleting_the_last_copy_deletes_the_book_for_sync() {
        let (mut s, a, _) = store();
        import(&s, a, "C:/Books/Dune.epub", "h");
        import(&s, a, "C:/Books/Emma.epub", "e");
        import(&s, a, "C:/Books/Emma copy.epub", "e");
        let gone = s
            .forget_files(
                &["C:/Books/Dune.epub".into(), "C:/Books/Emma.epub".into()],
                7,
            )
            .unwrap();
        assert_eq!(gone, vec!["h".to_string()]);
        assert!(s.book("h").unwrap().is_none());
        assert!(s.book_was_deleted("h").unwrap());
        // Emma has another copy, so it stays.
        assert_eq!(s.book("e").unwrap().unwrap().copies, 1);
        assert!(!s.book_was_deleted("e").unwrap());
    }

    #[test]
    fn a_missing_copy_does_not_keep_a_deleted_book() {
        let (mut s, a, _) = store();
        import(&s, a, "C:/Books/Dune.epub", "h");
        import(&s, a, "C:/Books/Gone.epub", "h");
        s.set_file_missing("C:/Books/Gone.epub", true).unwrap();
        let gone = s.forget_files(&["C:/Books/Dune.epub".into()], 7).unwrap();
        assert_eq!(gone, vec!["h".to_string()]);
    }
}
