//! Your own groups (the `shelves` table) and which books are in them.

use super::Store;
use crate::library::models::Shelf;
use rusqlite::params;

impl Store {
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
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store_with_books(hashes: &[&str]) -> Store {
        let s = Store::in_memory().unwrap();
        let f = s.add_folder("C:/Books", 1).unwrap();
        for h in hashes {
            s.ensure_book(h, "epub", 1).unwrap();
            s.upsert_file(&format!("C:/Books/{h}.epub"), h, Some(f.id), 100, 5, 1)
                .unwrap();
        }
        s
    }

    #[test]
    fn moves_many_books_between_shelves_at_once() {
        let mut s = store_with_books(&["h1", "h2"]);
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
}
