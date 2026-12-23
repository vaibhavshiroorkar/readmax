//! Your own groups (the `shelves` table) and which books are in them.

use super::Store;
use crate::error::{Error, Result};
use crate::library::models::Shelf;
use rusqlite::params;

/// A group name cleaned into a path: `/` separates levels, each level is
/// trimmed and empty levels are dropped. None when nothing is left.
pub fn group_path(name: &str) -> Option<String> {
    let levels: Vec<&str> = name
        .split('/')
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .collect();
    (!levels.is_empty()).then(|| levels.join("/"))
}

fn levels(path: &str) -> Vec<&str> {
    path.split('/').collect()
}

/// Everything before the last level: "" at the top.
fn parent(path: &str) -> String {
    path.rsplit_once('/')
        .map_or(String::new(), |(p, _)| p.to_owned())
}

fn same(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

/// `name` is `root` or a group below it, ignoring case.
fn in_subtree(name: &str, root: &str) -> bool {
    let (n, r) = (levels(name), levels(root));
    n.len() >= r.len() && n.iter().zip(&r).all(|(a, b)| same(a, b))
}

/// Gives each level of `path` the case it already has in `others`, so
/// `fiction/Fantasy` beside `Fiction` becomes `Fiction/Fantasy`.
fn adopt_case(path: &str, others: &[Shelf]) -> String {
    let mut out: Vec<String> = Vec::new();
    for (i, level) in levels(path).into_iter().enumerate() {
        let existing = others.iter().find_map(|g| {
            let l = levels(&g.name);
            let fits = l.len() > i
                && l[..i].iter().zip(&out).all(|(a, b)| same(a, b))
                && same(l[i], level);
            fits.then(|| l[i].to_owned())
        });
        out.push(existing.unwrap_or_else(|| level.to_owned()));
    }
    out.join("/")
}

fn refused(msg: String) -> Error {
    Error::Internal(msg)
}

fn clean(name: &str) -> Result<String> {
    group_path(name).ok_or_else(|| refused("A group needs a name.".into()))
}

/// Refuses when a new name equals, ignoring case, a group that stays.
fn check_free(renames: &[(i64, String)], others: &[Shelf]) -> Result<()> {
    for (_, name) in renames {
        if let Some(g) = others.iter().find(|g| same(&g.name, name)) {
            return Err(refused(format!(
                "A group named \"{}\" already exists.",
                g.name
            )));
        }
    }
    Ok(())
}

impl Store {
    /// Makes a group from a typed name. Parent levels take the case of
    /// existing groups; a name taken ignoring case is refused.
    pub fn create_shelf(&self, name: &str, now: i64) -> Result<Shelf> {
        let all = self.shelves()?;
        let name = adopt_case(&clean(name)?, &all);
        check_free(&[(0, name.clone())], &all)?;
        self.conn.execute(
            "INSERT INTO shelves (name, created_at) VALUES (?1, ?2)",
            params![name, now],
        )?;
        Ok(Shelf {
            id: self.conn.last_insert_rowid(),
            name,
            created_at: now,
            position: None,
        })
    }

    /// Renames `from` and every group below it in one transaction. Moving a
    /// group is a rename: `Fiction/Fantasy` to `Fantasy`. A group that moves
    /// to another level loses its place there; the groups below it keep
    /// theirs, since their siblings move with them.
    pub fn rename_group(&mut self, from: &str, to: &str) -> Result<()> {
        let (from, to) = (clean(from)?, clean(to)?);
        let (tree, others) = self.split_at(&from)?;
        let to = adopt_case(&to, &others);
        let depth = levels(&from).len();
        let renames: Vec<(i64, String)> = tree
            .iter()
            .map(|g| {
                let rest = &levels(&g.name)[depth..];
                let name = std::iter::once(to.as_str()).chain(rest.iter().copied());
                (g.id, name.collect::<Vec<_>>().join("/"))
            })
            .collect();
        check_free(&renames, &others)?;
        self.rewrite(&renames, &[])?;
        if !same(&parent(&from), &parent(&to)) {
            let roots = tree.iter().filter(|g| levels(&g.name).len() == depth);
            for g in roots {
                self.conn
                    .execute("UPDATE shelves SET position = NULL WHERE id = ?1", [g.id])?;
            }
        }
        Ok(())
    }

    /// Places the groups in the order given, first to last. One level's
    /// siblings at a time; ids not in the store are skipped.
    pub fn order_groups(&mut self, ids: &[i64]) -> Result<()> {
        let tx = self.conn.transaction()?;
        for (place, id) in ids.iter().enumerate() {
            tx.execute(
                "UPDATE shelves SET position = ?2 WHERE id = ?1",
                params![id, place as i64],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Deletes `path` and, with `subgroups`, every group below it. Without,
    /// the groups below move up a level. Books stay in the library.
    pub fn delete_group(&mut self, path: &str, subgroups: bool) -> Result<Vec<String>> {
        let path = clean(path)?;
        let (tree, others) = self.split_at(&path)?;
        let depth = levels(&path).len();
        let (own, below): (Vec<Shelf>, Vec<Shelf>) = tree
            .into_iter()
            .partition(|g| levels(&g.name).len() == depth);
        let mut deletes: Vec<i64> = own.iter().map(|g| g.id).collect();
        let mut renames = Vec::new();
        if subgroups {
            deletes.extend(below.iter().map(|g| g.id));
        } else {
            let parent = &levels(&path)[..depth - 1];
            for g in &below {
                let l = levels(&g.name);
                let name: Vec<&str> = parent.iter().chain(&l[depth..]).copied().collect();
                renames.push((g.id, name.join("/")));
            }
            check_free(&renames, &others)?;
        }
        self.rewrite(&renames, &deletes)?;
        Ok(self.prune_orphans()?)
    }

    /// The groups at `root` or below it, and the rest. Refuses an unknown root.
    fn split_at(&self, root: &str) -> Result<(Vec<Shelf>, Vec<Shelf>)> {
        let (tree, others): (Vec<Shelf>, Vec<Shelf>) = self
            .shelves()?
            .into_iter()
            .partition(|g| in_subtree(&g.name, root));
        if tree.is_empty() {
            return Err(refused(format!("There is no group named \"{root}\".")));
        }
        Ok((tree, others))
    }

    /// Deletes and renames rows in one transaction. Renames go through
    /// temporary names, so `A` to `A/B` beside `A/B` never trips the
    /// UNIQUE index halfway.
    fn rewrite(&mut self, renames: &[(i64, String)], deletes: &[i64]) -> Result<()> {
        let tx = self.conn.transaction()?;
        for id in deletes {
            tx.execute("DELETE FROM shelves WHERE id = ?1", [id])?;
        }
        for (id, _) in renames {
            tx.execute(
                "UPDATE shelves SET name = char(1) || id WHERE id = ?1",
                [id],
            )?;
        }
        for (id, name) in renames {
            tx.execute(
                "UPDATE shelves SET name = ?2 WHERE id = ?1",
                params![id, name],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn shelves(&self) -> rusqlite::Result<Vec<Shelf>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, name, created_at, position FROM shelves ORDER BY name COLLATE NOCASE",
        )?;
        stmt.query_map([], |r| {
            Ok(Shelf {
                id: r.get(0)?,
                name: r.get(1)?,
                created_at: r.get(2)?,
                position: r.get(3)?,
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

    fn names(s: &Store) -> Vec<String> {
        let mut n: Vec<String> = s.shelves().unwrap().into_iter().map(|g| g.name).collect();
        n.sort();
        n
    }

    fn make(s: &Store, names: &[&str]) {
        for n in names {
            s.create_shelf(n, 1).unwrap();
        }
    }

    #[test]
    fn group_paths_are_trimmed_by_level() {
        assert_eq!(
            group_path(" Fiction// Fantasy / ").as_deref(),
            Some("Fiction/Fantasy")
        );
        assert_eq!(group_path("Poems").as_deref(), Some("Poems"));
        assert_eq!(group_path(" / "), None);
        assert_eq!(group_path(""), None);
    }

    #[test]
    fn a_new_group_takes_the_case_of_its_parents_and_refuses_a_taken_name() {
        let s = store_with_books(&[]);
        make(&s, &["Fiction"]);
        assert!(s.create_shelf("fiction", 1).is_err());
        assert!(s.create_shelf(" / ", 1).is_err());
        let g = s.create_shelf(" fiction / Fantasy ", 1).unwrap();
        assert_eq!(g.name, "Fiction/Fantasy");
        assert!(s.create_shelf("FICTION/fantasy", 1).is_err());
        // An implied parent's case counts too.
        let g = s.create_shelf("fiction/fantasy/Epic", 1).unwrap();
        assert_eq!(g.name, "Fiction/Fantasy/Epic");
    }

    #[test]
    fn renaming_a_group_renames_its_subtree() {
        let mut s = store_with_books(&["h"]);
        make(&s, &["Fiction", "Fiction/Fantasy", "Fictional"]);
        let fantasy = s.shelves().unwrap()[1].clone();
        assert_eq!(fantasy.name, "Fiction/Fantasy");
        s.change_shelves(&["h".to_owned()], Some(fantasy.id), None)
            .unwrap();

        s.rename_group("fiction", " Books / Fiction ").unwrap();
        assert_eq!(
            names(&s),
            ["Books/Fiction", "Books/Fiction/Fantasy", "Fictional"]
        );
        // The row is renamed, not replaced: the book stays in it.
        assert_eq!(s.book("h").unwrap().unwrap().shelves, [fantasy.id]);
    }

    #[test]
    fn renaming_into_its_own_subtree_moves_everything_down() {
        let mut s = store_with_books(&[]);
        make(&s, &["A", "A/B"]);
        s.rename_group("A", "A/B").unwrap();
        assert_eq!(names(&s), ["A/B", "A/B/B"]);
    }

    #[test]
    fn renaming_to_a_taken_name_changes_nothing() {
        let mut s = store_with_books(&[]);
        make(&s, &["Fiction", "Fiction/Fantasy", "Books/fantasy"]);
        // "books" takes the case of the implied "Books"; then
        // "Books/Fantasy" is "Books/fantasy" ignoring case.
        let err = s.rename_group("Fiction", "books").unwrap_err();
        assert!(err.to_string().contains("already"), "{err}");
        assert_eq!(names(&s), ["Books/fantasy", "Fiction", "Fiction/Fantasy"]);
        assert!(s.rename_group("Fiction", " / ").is_err());
        assert!(s.rename_group("Nothing", "Else").is_err());
    }

    #[test]
    fn a_renamed_group_takes_the_case_of_its_new_parents() {
        let mut s = store_with_books(&[]);
        make(&s, &["Fiction", "Fiction/Fantasy", "Books/Crime"]);
        s.rename_group("Fiction", "books").unwrap();
        assert_eq!(names(&s), ["Books", "Books/Crime", "Books/Fantasy"]);
    }

    #[test]
    fn a_rename_may_change_only_the_case() {
        let mut s = store_with_books(&[]);
        make(&s, &["fiction", "fiction/Fantasy"]);
        s.rename_group("fiction", "Fiction").unwrap();
        assert_eq!(names(&s), ["Fiction", "Fiction/Fantasy"]);
    }

    #[test]
    fn an_implied_parent_renames_through_its_children() {
        let mut s = store_with_books(&[]);
        make(&s, &["Fiction/Fantasy", "Fiction/Crime"]);
        s.rename_group("Fiction", "Novels").unwrap();
        assert_eq!(names(&s), ["Novels/Crime", "Novels/Fantasy"]);
    }

    #[test]
    fn deleting_a_subtree_keeps_the_books() {
        let mut s = store_with_books(&["h"]);
        make(&s, &["Fiction", "Fiction/Fantasy", "Poems"]);
        let all = s.shelves().unwrap();
        let ids: Vec<i64> = all.iter().map(|g| g.id).collect();
        s.change_shelves(&["h".to_owned()], Some(ids[1]), None)
            .unwrap();
        s.change_shelves(&["h".to_owned()], Some(ids[2]), None)
            .unwrap();

        s.delete_group("fiction", true).unwrap();
        assert_eq!(names(&s), ["Poems"]);
        assert_eq!(s.book("h").unwrap().unwrap().shelves, [ids[2]]);
    }

    /// The caller deletes their cached covers.
    #[test]
    fn deleting_a_group_names_the_books_it_was_the_last_hold_on() {
        let mut s = store_with_books(&["gone"]);
        make(&s, &["Fiction"]);
        let id = s.shelves().unwrap()[0].id;
        s.change_shelves(&["gone".to_owned()], Some(id), None)
            .unwrap();
        let folder = s.folders().unwrap()[0].id;
        assert!(s.remove_folder(folder).unwrap().is_empty());
        assert_eq!(s.delete_group("Fiction", true).unwrap(), ["gone"]);
        assert!(s.book("gone").unwrap().is_none());
    }

    #[test]
    fn deleting_one_group_moves_its_children_up_a_level() {
        let mut s = store_with_books(&[]);
        make(
            &s,
            &["A/Fiction", "A/Fiction/Fantasy", "A/Fiction/Fantasy/Epic"],
        );
        s.delete_group("A/Fiction", false).unwrap();
        assert_eq!(names(&s), ["A/Fantasy", "A/Fantasy/Epic"]);

        // An implied group has no row: only its children move.
        make(&s, &["B/Crime"]);
        s.delete_group("B", false).unwrap();
        assert_eq!(names(&s), ["A/Fantasy", "A/Fantasy/Epic", "Crime"]);
    }

    fn position(s: &Store, name: &str) -> Option<i64> {
        s.shelves()
            .unwrap()
            .into_iter()
            .find(|g| g.name == name)
            .unwrap()
            .position
    }

    #[test]
    fn ordering_groups_saves_each_place() {
        let mut s = store_with_books(&[]);
        make(&s, &["A", "B", "C"]);
        assert_eq!(position(&s, "A"), None);
        let id = |s: &Store, n: &str| {
            s.shelves()
                .unwrap()
                .into_iter()
                .find(|g| g.name == n)
                .unwrap()
                .id
        };
        let order = [id(&s, "C"), id(&s, "A"), id(&s, "B")];
        s.order_groups(&order).unwrap();
        assert_eq!(position(&s, "C"), Some(0));
        assert_eq!(position(&s, "A"), Some(1));
        assert_eq!(position(&s, "B"), Some(2));
    }

    #[test]
    fn a_rename_keeps_the_place_and_a_move_drops_it() {
        let mut s = store_with_books(&[]);
        make(&s, &["A", "B", "B/Inner"]);
        let ids: Vec<i64> = s.shelves().unwrap().iter().map(|g| g.id).collect();
        s.order_groups(&ids).unwrap();
        s.rename_group("A", "Alpha").unwrap();
        assert_eq!(position(&s, "Alpha"), Some(0));
        // Nested into B: its old place means nothing at the new level.
        s.rename_group("Alpha", "B/Alpha").unwrap();
        assert_eq!(position(&s, "B/Alpha"), None);
        // A group below the one that moved keeps its place among its siblings.
        s.rename_group("B", "C/B").unwrap();
        assert_eq!(position(&s, "C/B"), None);
        assert_eq!(position(&s, "C/B/Inner"), Some(2));
    }

    #[test]
    fn moving_children_up_onto_a_taken_name_changes_nothing() {
        let mut s = store_with_books(&[]);
        make(&s, &["Fiction", "Fiction/Fantasy", "fantasy"]);
        assert!(s.delete_group("Fiction", false).is_err());
        assert_eq!(names(&s), ["Fiction", "Fiction/Fantasy", "fantasy"]);
    }
}
