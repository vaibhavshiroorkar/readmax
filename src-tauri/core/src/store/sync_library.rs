//! Groups, their books, tags, renamed titles, reading marks, favourites and
//! tier lists as sync sees them. The page turns these into registers and merges them with
//! other devices' (src/sync/organization.ts); this side only reads the tables and applies what the merge decided. Groups are
//! matched by name ignoring case, as `create_shelf` does, never by row id:
//! ids differ between devices.

use super::Store;
use super::tiers::{self, TierBook, TierList, TierSpot};
use crate::books::models::ReadMark;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncGroup {
    pub name: String,
    pub position: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncMember {
    pub group: String,
    pub hash: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncTag {
    pub hash: String,
    pub tag: String,
}

/// A book's title set by Rename.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncTitle {
    pub hash: String,
    pub title: String,
}

/// A book marked To read or Finished by hand.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SyncReadMark {
    pub hash: String,
    pub mark: ReadMark,
}

/// What this device holds now. `hashes` lists every book in the library,
/// so the page can tell a removed tag from one on a book not here yet.
#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryState {
    /// This database's own id (`Store::library_id`).
    pub library: String,
    pub hashes: Vec<String>,
    pub groups: Vec<SyncGroup>,
    pub members: Vec<SyncMember>,
    pub tags: Vec<SyncTag>,
    pub titles: Vec<SyncTitle>,
    pub read_marks: Vec<SyncReadMark>,
    /// Hashes of the favourites.
    pub favourites: Vec<String>,
    pub tier_lists: Vec<TierList>,
    /// Also the ones whose book is not in this library.
    pub tier_books: Vec<TierBook>,
}

/// What to change. Removals run last, so a group renamed elsewhere (old name
/// removed, new name added with its books) never loses a book on the way.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct LibraryChanges {
    pub groups: Vec<SyncGroup>,
    pub remove_groups: Vec<String>,
    pub add_members: Vec<SyncMember>,
    pub remove_members: Vec<SyncMember>,
    pub add_tags: Vec<SyncTag>,
    pub remove_tags: Vec<SyncTag>,
    pub set_titles: Vec<SyncTitle>,
    /// Books that go back to their own title.
    pub remove_titles: Vec<String>,
    pub set_read_marks: Vec<SyncReadMark>,
    /// Books whose status comes from progress again.
    pub remove_read_marks: Vec<String>,
    pub add_favourites: Vec<String>,
    pub remove_favourites: Vec<String>,
    pub set_tier_lists: Vec<TierList>,
    /// Ids. Their books go with them.
    pub remove_tier_lists: Vec<String>,
    pub set_tier_books: Vec<TierBook>,
    pub remove_tier_books: Vec<TierSpot>,
}

fn key(name: &str) -> String {
    name.to_lowercase()
}

/// The `settings` key that holds the database's id.
const LIBRARY_ID_KEY: &str = "library_id";

impl Store {
    /// A random id made once per database file. The page keeps a copy beside
    /// its sync notes: when they differ, the database is another one, and what
    /// it lacks was lost, not deleted (src/sync/settingsSync.ts). A restore
    /// from a backup must remove it, so that the restored copy gets a new one.
    pub fn library_id(&self) -> rusqlite::Result<String> {
        if let Some(id) = self.setting(LIBRARY_ID_KEY)? {
            return Ok(id);
        }
        let id: String = self
            .conn
            .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?;
        self.set_setting(LIBRARY_ID_KEY, &id)?;
        Ok(id)
    }

    pub fn library_state(&self) -> rusqlite::Result<LibraryState> {
        let strings = |sql: &str| -> rusqlite::Result<Vec<String>> {
            let mut stmt = self.conn.prepare(sql)?;
            let rows = stmt.query_map([], |r| r.get(0))?;
            rows.collect()
        };
        let mut groups = self
            .conn
            .prepare("SELECT name, position FROM shelves ORDER BY name")?;
        let groups = groups
            .query_map([], |r| {
                Ok(SyncGroup {
                    name: r.get(0)?,
                    position: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut members = self.conn.prepare(
            "SELECT s.name, b.hash FROM shelf_books b JOIN shelves s ON s.id = b.shelf_id
             ORDER BY s.name, b.hash",
        )?;
        let members = members
            .query_map([], |r| {
                Ok(SyncMember {
                    group: r.get(0)?,
                    hash: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut tags = self
            .conn
            .prepare("SELECT hash, tag FROM book_tags ORDER BY hash, tag")?;
        let tags = tags
            .query_map([], |r| {
                Ok(SyncTag {
                    hash: r.get(0)?,
                    tag: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut titles = self.conn.prepare(
            "SELECT hash, custom_title FROM books WHERE custom_title IS NOT NULL ORDER BY hash",
        )?;
        let titles = titles
            .query_map([], |r| {
                Ok(SyncTitle {
                    hash: r.get(0)?,
                    title: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut read_marks = self.conn.prepare(
            "SELECT hash, read_mark FROM books WHERE read_mark IS NOT NULL ORDER BY hash",
        )?;
        let read_marks = read_marks
            .query_map([], |r| {
                Ok(SyncReadMark {
                    hash: r.get(0)?,
                    mark: r.get(1)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let tiers = self.tiers()?;
        Ok(LibraryState {
            library: self.library_id()?,
            hashes: strings("SELECT hash FROM books ORDER BY hash")?,
            groups,
            members,
            tags,
            titles,
            read_marks,
            favourites: strings("SELECT hash FROM books WHERE favourite = 1 ORDER BY hash")?,
            tier_lists: tiers.lists,
            tier_books: tiers.books,
        })
    }

    /// Applies other devices' changes in one transaction. Books not in this
    /// library are skipped; the page offers them again on a later sync.
    pub fn apply_library(&mut self, c: &LibraryChanges, now: i64) -> rusqlite::Result<()> {
        let tx = self.conn.transaction()?;
        let mut ids: HashMap<String, i64> = {
            let mut stmt = tx.prepare("SELECT id, name FROM shelves")?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?;
            rows.map(|row| row.map(|(id, name)| (key(&name), id)))
                .collect::<rusqlite::Result<_>>()?
        };
        for g in &c.groups {
            if let Some(id) = ids.get(&key(&g.name)) {
                tx.execute(
                    "UPDATE shelves SET name = ?2, position = ?3 WHERE id = ?1",
                    params![id, g.name, g.position],
                )?;
            } else {
                tx.execute(
                    "INSERT INTO shelves (name, created_at, position) VALUES (?1, ?2, ?3)",
                    params![g.name, now, g.position],
                )?;
                ids.insert(key(&g.name), tx.last_insert_rowid());
            }
        }
        for m in &c.add_members {
            if let Some(id) = ids.get(&key(&m.group)) {
                tx.execute(
                    "INSERT OR IGNORE INTO shelf_books (shelf_id, hash)
                     SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM books WHERE hash = ?2)",
                    params![id, m.hash],
                )?;
            }
        }
        for t in &c.add_tags {
            tx.execute(
                "INSERT OR IGNORE INTO book_tags (hash, tag)
                 SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM books WHERE hash = ?1)",
                params![t.hash, t.tag],
            )?;
        }
        for m in &c.remove_members {
            if let Some(id) = ids.get(&key(&m.group)) {
                tx.execute(
                    "DELETE FROM shelf_books WHERE shelf_id = ?1 AND hash = ?2",
                    params![id, m.hash],
                )?;
            }
        }
        for t in &c.remove_tags {
            tx.execute(
                "DELETE FROM book_tags WHERE hash = ?1 AND tag = ?2",
                params![t.hash, t.tag],
            )?;
        }
        // A book not here changes no row; the page offers it again later.
        for t in &c.set_titles {
            tx.execute(
                "UPDATE books SET custom_title = ?2 WHERE hash = ?1",
                params![t.hash, t.title],
            )?;
        }
        for hash in &c.remove_titles {
            tx.execute(
                "UPDATE books SET custom_title = NULL WHERE hash = ?1",
                [hash],
            )?;
        }
        for m in &c.set_read_marks {
            tx.execute(
                "UPDATE books SET read_mark = ?2 WHERE hash = ?1",
                params![m.hash, m.mark],
            )?;
        }
        for hash in &c.remove_read_marks {
            tx.execute("UPDATE books SET read_mark = NULL WHERE hash = ?1", [hash])?;
        }
        for (hashes, favourite) in [(&c.add_favourites, true), (&c.remove_favourites, false)] {
            for hash in hashes {
                tx.execute(
                    "UPDATE books SET favourite = ?2 WHERE hash = ?1",
                    params![hash, favourite],
                )?;
            }
        }
        tiers::apply(&tx, c, now)?;
        for name in &c.remove_groups {
            if let Some(id) = ids.remove(&key(name)) {
                tx.execute("DELETE FROM shelves WHERE id = ?1", [id])?;
            }
        }
        tx.commit()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store_with(hashes: &[&str]) -> Store {
        let s = Store::in_memory().unwrap();
        for h in hashes {
            s.upsert_book(h, &format!("{h}.pdf"), "pdf", 1, 1, 1)
                .unwrap();
        }
        s
    }

    fn group(name: &str, position: Option<i64>) -> SyncGroup {
        SyncGroup {
            name: name.into(),
            position,
        }
    }

    fn member(group: &str, hash: &str) -> SyncMember {
        SyncMember {
            group: group.into(),
            hash: hash.into(),
        }
    }

    fn tag(hash: &str, tag: &str) -> SyncTag {
        SyncTag {
            hash: hash.into(),
            tag: tag.into(),
        }
    }

    #[test]
    fn state_lists_groups_members_tags_and_books() {
        let mut s = store_with(&["a", "b"]);
        let g = s.create_shelf("Fiction", 1).unwrap();
        s.change_shelves(&["a".into()], Some(g.id), None).unwrap();
        s.set_tags("b", &["sci-fi".into()]).unwrap();
        let st = s.library_state().unwrap();
        assert_eq!(st.hashes, ["a", "b"]);
        assert_eq!(st.groups, [group("Fiction", None)]);
        assert_eq!(st.members, [member("Fiction", "a")]);
        assert_eq!(st.tags, [tag("b", "sci-fi")]);
    }

    #[test]
    fn a_library_keeps_its_id_and_another_has_its_own() {
        let s = store_with(&[]);
        let id = s.library_state().unwrap().library;
        assert_eq!(id.len(), 32);
        assert_eq!(s.library_state().unwrap().library, id);
        assert_ne!(store_with(&[]).library_state().unwrap().library, id);
    }

    #[test]
    fn applying_another_devices_state_reproduces_it() {
        let mut s = store_with(&["a", "b"]);
        s.apply_library(
            &LibraryChanges {
                groups: vec![group("Fiction", Some(1)), group("Fiction/Fantasy", None)],
                add_members: vec![member("fiction/fantasy", "a")],
                add_tags: vec![tag("b", "later")],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        let st = s.library_state().unwrap();
        assert_eq!(
            st.groups,
            [group("Fiction", Some(1)), group("Fiction/Fantasy", None)]
        );
        assert_eq!(st.members, [member("Fiction/Fantasy", "a")]);
        assert_eq!(st.tags, [tag("b", "later")]);
    }

    #[test]
    fn a_group_matches_by_name_ignoring_case() {
        let mut s = store_with(&[]);
        s.create_shelf("fiction", 1).unwrap();
        s.apply_library(
            &LibraryChanges {
                groups: vec![group("Fiction", Some(3))],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        assert_eq!(
            s.library_state().unwrap().groups,
            [group("Fiction", Some(3))]
        );
    }

    #[test]
    fn removals_take_books_out_and_delete_groups() {
        let mut s = store_with(&["a"]);
        let g = s.create_shelf("Old", 1).unwrap();
        s.change_shelves(&["a".into()], Some(g.id), None).unwrap();
        s.set_tags("a", &["x".into(), "y".into()]).unwrap();
        s.apply_library(
            &LibraryChanges {
                remove_tags: vec![tag("a", "x")],
                remove_groups: vec!["old".into()],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        let st = s.library_state().unwrap();
        assert!(st.groups.is_empty() && st.members.is_empty());
        assert_eq!(st.tags, [tag("a", "y")]);
    }

    #[test]
    fn a_rename_elsewhere_keeps_the_books() {
        let mut s = store_with(&["a"]);
        let g = s.create_shelf("Old", 1).unwrap();
        s.change_shelves(&["a".into()], Some(g.id), None).unwrap();
        s.apply_library(
            &LibraryChanges {
                groups: vec![group("New", None)],
                add_members: vec![member("New", "a")],
                remove_members: vec![member("Old", "a")],
                remove_groups: vec!["Old".into()],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        let st = s.library_state().unwrap();
        assert_eq!(st.groups, [group("New", None)]);
        assert_eq!(st.members, [member("New", "a")]);
    }

    fn title(hash: &str, title: &str) -> SyncTitle {
        SyncTitle {
            hash: hash.into(),
            title: title.into(),
        }
    }

    #[test]
    fn titles_travel_and_reset() {
        let mut s = store_with(&["a", "b"]);
        s.set_custom_title("a", Some("Mine")).unwrap();
        assert_eq!(s.library_state().unwrap().titles, [title("a", "Mine")]);

        s.apply_library(
            &LibraryChanges {
                set_titles: vec![title("b", "Theirs"), title("zz", "Not here")],
                remove_titles: vec!["a".into()],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        assert_eq!(s.library_state().unwrap().titles, [title("b", "Theirs")]);
        assert_eq!(s.book("a").unwrap().unwrap().custom_title, None);
    }

    /// Through JSON, as the page sends and reads it.
    #[test]
    fn read_marks_travel_and_clear() {
        let mut s = store_with(&["a", "b"]);
        s.set_read_mark(&["a".into()], Some(ReadMark::ToRead))
            .unwrap();
        let sent = serde_json::to_value(s.library_state().unwrap()).unwrap();
        assert_eq!(
            sent["readMarks"],
            serde_json::json!([{ "hash": "a", "mark": "toRead" }])
        );

        let changes: LibraryChanges = serde_json::from_value(serde_json::json!({
            "setReadMarks": [
                { "hash": "b", "mark": "finished" },
                { "hash": "zz", "mark": "finished" },
            ],
            "removeReadMarks": ["a"],
        }))
        .unwrap();
        s.apply_library(&changes, 5).unwrap();
        let b = SyncReadMark {
            hash: "b".into(),
            mark: ReadMark::Finished,
        };
        assert_eq!(s.library_state().unwrap().read_marks, [b]);
    }

    /// Through JSON, as the page sends and reads it.
    #[test]
    fn favourites_travel_and_clear() {
        let mut s = store_with(&["a", "b"]);
        s.set_favourite(&["a".into()], true).unwrap();
        let sent = serde_json::to_value(s.library_state().unwrap()).unwrap();
        assert_eq!(sent["favourites"], serde_json::json!(["a"]));

        let changes: LibraryChanges = serde_json::from_value(serde_json::json!({
            "addFavourites": ["b", "zz"],
            "removeFavourites": ["a"],
        }))
        .unwrap();
        s.apply_library(&changes, 5).unwrap();
        assert_eq!(s.library_state().unwrap().favourites, ["b"]);
    }

    #[test]
    fn a_book_not_in_this_library_is_skipped() {
        let mut s = store_with(&[]);
        s.apply_library(
            &LibraryChanges {
                groups: vec![group("G", None)],
                add_members: vec![member("G", "zz")],
                add_tags: vec![tag("zz", "t")],
                ..Default::default()
            },
            5,
        )
        .unwrap();
        let st = s.library_state().unwrap();
        assert!(st.members.is_empty() && st.tags.is_empty());
    }
}
