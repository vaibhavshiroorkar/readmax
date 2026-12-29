//! Files that could not be imported and books that would not open, kept
//! until they work, so Settings > Library problems can list them. Also the
//! books with more than one file in the library folders.

use super::Store;
use rusqlite::{OptionalExtension, params};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Failure {
    pub id: i64,
    pub name: String,
    pub message: String,
    /// The book that would not open. None: a file that was not imported.
    pub hash: Option<String>,
    /// The file that was not imported.
    pub path: Option<String>,
    pub folder_id: Option<i64>,
}

/// A file that could not be imported, as the scan or the picker saw it.
#[derive(Debug, Clone, Default)]
pub struct FailedFile<'a> {
    pub path: &'a str,
    pub folder_id: Option<i64>,
    pub name: &'a str,
    pub message: &'a str,
    pub size: i64,
    pub mtime: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyFile {
    pub path: String,
    pub name: String,
    pub folder_id: i64,
    pub size: i64,
}

/// A book with two or more files in the library folders.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ExtraCopies {
    pub hash: String,
    pub files: Vec<CopyFile>,
}

const FAILURE: &str = "SELECT id, name, message, hash, path, folder_id FROM failures";

fn failure(r: &rusqlite::Row) -> rusqlite::Result<Failure> {
    Ok(Failure {
        id: r.get(0)?,
        name: r.get(1)?,
        message: r.get(2)?,
        hash: r.get(3)?,
        path: r.get(4)?,
        folder_id: r.get(5)?,
    })
}

impl Store {
    /// A row the user cleared stays cleared while its file is unchanged.
    pub fn note_failed_file(&self, f: &FailedFile, now: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO failures (path, folder_id, name, message, size, mtime, at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(path) DO UPDATE SET
                hidden = hidden AND size = excluded.size AND mtime = excluded.mtime,
                folder_id = excluded.folder_id, name = excluded.name,
                message = excluded.message, size = excluded.size,
                mtime = excluded.mtime, at = excluded.at",
            params![f.path, f.folder_id, f.name, f.message, f.size, f.mtime, now],
        )?;
        Ok(())
    }

    pub fn clear_failed_file(&self, path: &str) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM failures WHERE path = ?1", [path])?;
        Ok(())
    }

    /// Paths of a folder's failed files, so a scan can drop those now gone.
    pub fn failed_files_in(&self, folder_id: i64) -> rusqlite::Result<Vec<String>> {
        let mut stmt = self
            .conn
            .prepare("SELECT path FROM failures WHERE folder_id = ?1 AND path IS NOT NULL")?;
        stmt.query_map([folder_id], |r| r.get(0))?.collect()
    }

    /// A book that would not open. One whose file is gone is listed as
    /// missing instead, and an unknown book not at all.
    pub fn note_open_failure(&self, hash: &str, message: &str, now: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "INSERT INTO failures (hash, name, message, at)
             SELECT ?1, '', ?2, ?3
             WHERE EXISTS (SELECT 1 FROM files WHERE hash = ?1 AND missing = 0)
             ON CONFLICT(hash) DO UPDATE SET message = excluded.message, at = excluded.at",
            params![hash, message, now],
        )?;
        Ok(())
    }

    pub fn clear_open_failure(&self, hash: &str) -> rusqlite::Result<()> {
        self.conn
            .execute("DELETE FROM failures WHERE hash = ?1", [hash])?;
        Ok(())
    }

    pub fn failure(&self, id: i64) -> rusqlite::Result<Option<Failure>> {
        self.conn
            .query_row(&format!("{FAILURE} WHERE id = ?1"), [id], failure)
            .optional()
    }

    pub fn failures(&self) -> rusqlite::Result<Vec<Failure>> {
        let mut stmt = self.conn.prepare(&format!(
            "{FAILURE} WHERE hidden = 0 AND (hash IS NULL OR EXISTS
                (SELECT 1 FROM files WHERE files.hash = failures.hash AND missing = 0))
             ORDER BY at DESC, id DESC"
        ))?;
        stmt.query_map([], failure)?.collect()
    }

    /// The user cleared the row. A file in a library folder is hidden, not
    /// forgotten, or the next scan would list it again.
    pub fn dismiss_failure(&self, id: i64) -> rusqlite::Result<()> {
        self.conn.execute(
            "DELETE FROM failures WHERE id = ?1 AND folder_id IS NULL",
            [id],
        )?;
        self.conn
            .execute("UPDATE failures SET hidden = 1 WHERE id = ?1", [id])?;
        Ok(())
    }

    pub fn extra_copies(&self) -> rusqlite::Result<Vec<ExtraCopies>> {
        let mut stmt = self.conn.prepare(
            "SELECT hash, path, name, folder_id, size FROM files
             WHERE missing = 0 AND folder_id IS NOT NULL AND hash IN (
                SELECT hash FROM files WHERE missing = 0 AND folder_id IS NOT NULL
                GROUP BY hash HAVING count(*) > 1)
             ORDER BY hash, path",
        )?;
        let rows = stmt.query_map([], |r| {
            let path: String = r.get(1)?;
            let name: Option<String> = r.get(2)?;
            Ok((
                r.get::<_, String>(0)?,
                CopyFile {
                    name: name.unwrap_or_else(|| super::name_from_path(&path)),
                    path,
                    folder_id: r.get(3)?,
                    size: r.get(4)?,
                },
            ))
        })?;
        let mut out: Vec<ExtraCopies> = Vec::new();
        for row in rows {
            let (hash, file) = row?;
            match out.last_mut() {
                Some(last) if last.hash == hash => last.files.push(file),
                _ => out.push(ExtraCopies {
                    hash,
                    files: vec![file],
                }),
            }
        }
        Ok(out)
    }

    /// Present files of a book outside every library folder, newest first.
    pub fn loose_files(&self, hash: &str) -> rusqlite::Result<Vec<String>> {
        let mut stmt = self.conn.prepare(
            "SELECT path FROM files WHERE hash = ?1 AND missing = 0 AND folder_id IS NULL
             ORDER BY seen_at DESC",
        )?;
        stmt.query_map([hash], |r| r.get(0))?.collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn failed(path: &str, folder_id: Option<i64>, size: i64) -> FailedFile<'_> {
        FailedFile {
            path,
            folder_id,
            name: "Broken.epub",
            message: "no access",
            size,
            mtime: 1,
        }
    }

    #[test]
    fn a_failed_file_is_listed_until_it_works() {
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder("C:/Books", 1).unwrap().id;
        s.note_failed_file(&failed("C:/Books/b.epub", Some(folder), 5), 1)
            .unwrap();
        s.note_failed_file(&failed("C:/Books/b.epub", Some(folder), 5), 2)
            .unwrap();
        let listed = s.failures().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].path.as_deref(), Some("C:/Books/b.epub"));
        s.clear_failed_file("C:/Books/b.epub").unwrap();
        assert!(s.failures().unwrap().is_empty());
    }

    #[test]
    fn a_cleared_row_returns_only_when_the_file_changes() {
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder("C:/Books", 1).unwrap().id;
        let path = "C:/Books/b.epub";
        s.note_failed_file(&failed(path, Some(folder), 5), 1)
            .unwrap();
        s.dismiss_failure(s.failures().unwrap()[0].id).unwrap();
        s.note_failed_file(&failed(path, Some(folder), 5), 2)
            .unwrap();
        assert!(s.failures().unwrap().is_empty());
        s.note_failed_file(&failed(path, Some(folder), 6), 3)
            .unwrap();
        assert_eq!(s.failures().unwrap().len(), 1);
        // Outside the folders nothing scans it again, so the row just goes.
        s.note_failed_file(&failed("D:/x.epub", None, 5), 4)
            .unwrap();
        let loose = s.failures().unwrap()[0].id;
        s.dismiss_failure(loose).unwrap();
        assert!(s.failure(loose).unwrap().is_none());
    }

    #[test]
    fn a_book_that_would_not_open_is_listed_while_its_file_is_there() {
        let mut s = Store::in_memory().unwrap();
        s.upsert_book("h", "C:/b.epub", "epub", 1, 1, 1).unwrap();
        s.note_open_failure("h", "bad zip", 1).unwrap();
        s.note_open_failure("h", "worse zip", 2).unwrap();
        s.note_open_failure("unknown", "x", 2).unwrap();
        let listed = s.failures().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].message, "worse zip");
        s.set_file_missing("C:/b.epub", true).unwrap();
        assert!(s.failures().unwrap().is_empty(), "it is a missing book now");
        s.set_file_missing("C:/b.epub", false).unwrap();
        s.clear_open_failure("h").unwrap();
        assert!(s.failures().unwrap().is_empty());
        s.note_open_failure("h", "bad zip", 3).unwrap();
        s.delete_book("h", 4).unwrap();
        assert!(s.failures().unwrap().is_empty());
    }

    #[test]
    fn only_files_in_library_folders_are_extra_copies() {
        let s = Store::in_memory().unwrap();
        let folder = s.add_folder("C:/Books", 1).unwrap().id;
        s.ensure_book("h", "epub", 1).unwrap();
        s.upsert_file("C:/Downloads/Emma.epub", "h", None, 9, 1, 1)
            .unwrap();
        s.upsert_file("C:/Books/Emma.epub", "h", Some(folder), 9, 1, 1)
            .unwrap();
        assert!(s.extra_copies().unwrap().is_empty(), "the user's original");
        assert_eq!(s.loose_files("h").unwrap(), ["C:/Downloads/Emma.epub"]);
        s.upsert_file("C:/Books/Old/Emma.epub", "h", Some(folder), 9, 1, 1)
            .unwrap();
        let extra = s.extra_copies().unwrap();
        assert_eq!(extra.len(), 1);
        let paths: Vec<_> = extra[0].files.iter().map(|f| f.path.as_str()).collect();
        assert_eq!(paths, ["C:/Books/Emma.epub", "C:/Books/Old/Emma.epub"]);
        s.set_file_missing("C:/Books/Old/Emma.epub", true).unwrap();
        assert!(s.extra_copies().unwrap().is_empty());
    }
}
