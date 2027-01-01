//! Tier lists: named lists whose books sit in rows (S, A, B, C, D) or are not
//! ranked yet (docs/superpowers/specs/2026-12-26-favourites-and-tier-lists-design.md).
//! An entry does not point at `books`: a book that leaves the library stays in
//! its lists, under the title and author noted when it was added or moved.

use super::{LibraryChanges, Store};
use crate::books::models::BookEntry;
use crate::error::{Error, Result};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// The most books that adding can put in one list, and in all of them. Sync
/// can bring more; those are kept.
pub const MAX_IN_LIST: usize = 200;
pub const MAX_IN_ALL: usize = 2000;
/// The longest name of a list, in characters.
pub const MAX_NAME: usize = 60;
/// The longest name of a row, in characters.
pub const MAX_ROW_NAME: usize = 20;
/// The colours a row can have, as numbers in the page's palette.
const COLOURS: std::ops::RangeInclusive<i64> = 1..=8;

/// The space between two neighbours, so that a book moved between them
/// changes no entry but its own. Whole numbers: a fraction could change on
/// its way through JSON, and sync would then send it back and forth.
const GAP: i64 = 65_536;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TierRow {
    /// What a book's `row` names, so a new name or order moves no book.
    pub id: i64,
    pub name: String,
    /// 1 to 8, a place in the page's palette.
    pub colour: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TierList {
    /// Random, and the same on every device: two lists may share a name.
    pub id: String,
    pub name: String,
    pub rows: Vec<TierRow>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TierBook {
    pub list: String,
    pub hash: String,
    /// A row's id; None: not ranked.
    pub row: Option<i64>,
    /// Orders the books of one row.
    pub spot: i64,
    pub title: String,
    pub author: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TierSpot {
    pub list: String,
    pub hash: String,
}

/// Every list by name, and every entry in the order its row shows it.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Tiers {
    pub lists: Vec<TierList>,
    pub books: Vec<TierBook>,
}

/// The rows of a new list. The colours go from warm to cool.
fn first_rows() -> Vec<TierRow> {
    (1..)
        .zip(["S", "A", "B", "C", "D"])
        .map(|(n, name)| TierRow {
            id: n,
            name: name.to_owned(),
            colour: n,
        })
        .collect()
}

fn refused(text: impl Into<String>) -> Error {
    Error::Internal(text.into())
}

fn no_row() -> Error {
    refused("This row is not in the tier list.")
}

/// The name of `what`, a tier list or a row of one.
fn clean_name<'a>(name: &'a str, what: &str, max: usize) -> Result<&'a str> {
    let name = name.trim();
    if name.is_empty() {
        return Err(refused(format!("{what} needs a name.")));
    }
    if name.chars().count() > max {
        return Err(refused(format!("{what}'s name can have {max} characters.")));
    }
    Ok(name)
}

fn clean_list_name(name: &str) -> Result<&str> {
    clean_name(name, "A tier list", MAX_NAME)
}

fn to_json(rows: &[TierRow]) -> rusqlite::Result<String> {
    serde_json::to_string(rows).map_err(|e| rusqlite::Error::ToSqlConversionFailure(e.into()))
}

fn from_json(text: &str) -> rusqlite::Result<Vec<TierRow>> {
    serde_json::from_str(text).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, e.into())
    })
}

/// The title the library shows: your name for it, its own, or its file's.
fn shown_title(book: &BookEntry) -> String {
    let title = book.custom_title.as_ref().or(book.title.as_ref());
    title.cloned().unwrap_or_else(|| {
        let name = &book.file_name;
        let stem = name
            .rsplit_once('.')
            .map_or(name.as_str(), |(stem, _)| stem);
        stem.to_owned()
    })
}

/// A spot between two neighbours, or None when they stand too close.
fn between(previous: Option<i64>, next: Option<i64>) -> Option<i64> {
    match (previous, next) {
        (None, None) => Some(0),
        (Some(p), None) => Some(p + GAP),
        (None, Some(n)) => Some(n - GAP),
        (Some(p), Some(n)) => (n - p >= 2).then(|| p + (n - p) / 2),
    }
}

fn save_list(conn: &Connection, list: &TierList, now: i64) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO tier_lists (id, name, rows, created_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, rows = excluded.rows",
        params![list.id, list.name, to_json(&list.rows)?, now],
    )?;
    Ok(())
}

/// Adds or replaces an entry. Without its list there is nowhere to put it.
fn save_book(conn: &Connection, b: &TierBook) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO tier_books (list_id, hash, row, spot, title, author)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6
         WHERE EXISTS (SELECT 1 FROM tier_lists WHERE id = ?1)",
        params![b.list, b.hash, b.row, b.spot, b.title, b.author],
    )?;
    Ok(())
}

/// Other devices' changes (`Store::apply_library`).
pub(super) fn apply(conn: &Connection, c: &LibraryChanges, now: i64) -> rusqlite::Result<()> {
    for list in &c.set_tier_lists {
        save_list(conn, list, now)?;
    }
    for book in &c.set_tier_books {
        save_book(conn, book)?;
    }
    for b in &c.remove_tier_books {
        conn.execute(
            "DELETE FROM tier_books WHERE list_id = ?1 AND hash = ?2",
            [&b.list, &b.hash],
        )?;
    }
    for id in &c.remove_tier_lists {
        conn.execute("DELETE FROM tier_lists WHERE id = ?1", [id])?;
    }
    Ok(())
}

impl Store {
    pub fn tiers(&self) -> rusqlite::Result<Tiers> {
        let mut lists = self.conn.prepare("SELECT id, name, rows FROM tier_lists")?;
        let mut lists: Vec<TierList> = lists
            .query_map([], |r| {
                Ok(TierList {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    rows: from_json(&r.get::<_, String>(2)?)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        lists.sort_by_cached_key(|l| (l.name.to_lowercase(), l.id.clone()));
        // Two devices can choose one spot: the hash then decides, the same
        // way on both.
        let mut books = self.conn.prepare(
            "SELECT list_id, hash, row, spot, title, author FROM tier_books
             ORDER BY list_id, row, spot, hash",
        )?;
        let books = books
            .query_map([], |r| {
                Ok(TierBook {
                    list: r.get(0)?,
                    hash: r.get(1)?,
                    row: r.get(2)?,
                    spot: r.get(3)?,
                    title: r.get(4)?,
                    author: r.get(5)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(Tiers { lists, books })
    }

    fn tier_list(&self, id: &str) -> Result<(TierList, Vec<TierBook>)> {
        let Tiers { lists, mut books } = self.tiers()?;
        let list = lists
            .into_iter()
            .find(|l| l.id == id)
            .ok_or_else(|| refused("This tier list was deleted."))?;
        books.retain(|b| b.list == id);
        Ok((list, books))
    }

    pub fn create_tier_list(&self, name: &str, now: i64) -> Result<TierList> {
        let id = self
            .conn
            .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?;
        let list = TierList {
            id,
            name: clean_list_name(name)?.to_owned(),
            rows: first_rows(),
        };
        save_list(&self.conn, &list, now)?;
        Ok(list)
    }

    pub fn rename_tier_list(&self, id: &str, name: &str) -> Result<()> {
        let name = clean_list_name(name)?.to_owned();
        let list = TierList {
            name,
            ..self.tier_list(id)?.0
        };
        Ok(save_list(&self.conn, &list, 0)?)
    }

    /// Gives a row a new name, a new colour, or both. None keeps what the row
    /// has, which another device may have changed since the page read it.
    pub fn change_tier_row(
        &self,
        id: &str,
        row: i64,
        name: Option<&str>,
        colour: Option<i64>,
    ) -> Result<()> {
        let mut list = self.tier_list(id)?.0;
        let row = list
            .rows
            .iter_mut()
            .find(|r| r.id == row)
            .ok_or_else(no_row)?;
        if let Some(name) = name {
            row.name = clean_name(name, "A row", MAX_ROW_NAME)?.to_owned();
        }
        if let Some(colour) = colour {
            if !COLOURS.contains(&colour) {
                return Err(refused("A row's colour is a number from 1 to 8."));
            }
            row.colour = colour;
        }
        Ok(save_list(&self.conn, &list, 0)?)
    }

    /// Deletes the list. Its books stay in the library.
    pub fn delete_tier_list(&self, id: &str) -> Result<()> {
        self.conn
            .execute("DELETE FROM tier_lists WHERE id = ?1", [id])?;
        Ok(())
    }

    /// Puts books at the end of Not ranked, all or none, and returns how many
    /// were new to the list. One that is there keeps its row. Books not in
    /// the library are skipped.
    pub fn add_to_tier_list(&mut self, id: &str, hashes: &[String]) -> Result<usize> {
        let (list, listed) = self.tier_list(id)?;
        let mut there: HashSet<String> = listed.iter().map(|b| b.hash.clone()).collect();
        let last = listed.iter().rfind(|b| b.row.is_none()).map(|b| b.spot);
        let mut added: Vec<TierBook> = Vec::new();
        for hash in hashes {
            let Some(book) = self.book(hash)? else {
                continue;
            };
            if !there.insert(hash.clone()) {
                continue;
            }
            let previous = added.last().map(|b| b.spot).or(last);
            added.push(TierBook {
                list: list.id.clone(),
                hash: hash.clone(),
                row: None,
                spot: previous.map_or(0, |spot| spot + GAP),
                title: shown_title(&book),
                author: book.author,
            });
        }
        let in_all: usize = self
            .conn
            .query_row("SELECT count(*) FROM tier_books", [], |r| {
                r.get::<_, i64>(0)
            })?
            .try_into()
            .map_err(|_| refused("a count below zero"))?;
        if listed.len() + added.len() > MAX_IN_LIST {
            return Err(refused(format!(
                "A tier list can hold {MAX_IN_LIST} books. {} has {}.",
                list.name,
                listed.len()
            )));
        }
        if in_all + added.len() > MAX_IN_ALL {
            return Err(refused(format!(
                "All tier lists together can hold 2,000 books. They have {in_all}."
            )));
        }
        let tx = self.conn.transaction()?;
        for book in &added {
            save_book(&tx, book)?;
        }
        tx.commit()?;
        Ok(added.len())
    }

    /// Moves a book to `row` (None: not ranked), in front of `before` or, when
    /// that is None or no longer in the row, at the end.
    pub fn place_tier_book(
        &mut self,
        id: &str,
        hash: &str,
        row: Option<i64>,
        before: Option<&str>,
    ) -> Result<()> {
        let (list, mut books) = self.tier_list(id)?;
        if row.is_some_and(|row| list.rows.iter().all(|r| r.id != row)) {
            return Err(no_row());
        }
        let at = books
            .iter()
            .position(|b| b.hash == hash)
            .ok_or_else(|| refused("This book was taken out of the tier list."))?;
        let mut book = books.remove(at);
        book.row = row;
        if let Some(entry) = self.book(hash)? {
            book.title = shown_title(&entry);
            book.author = entry.author;
        }
        books.retain(|b| b.row == row);
        let to = before
            .and_then(|before| books.iter().position(|b| b.hash == before))
            .unwrap_or(books.len());
        let previous = to.checked_sub(1).map(|i| books[i].spot);
        let next = books.get(to).map(|b| b.spot);
        let changed = match between(previous, next) {
            Some(spot) => vec![TierBook { spot, ..book }],
            None => {
                books.insert(to, book);
                books
                    .into_iter()
                    .zip((0..).step_by(GAP as usize))
                    .map(|(b, spot)| TierBook { spot, ..b })
                    .collect()
            }
        };
        let tx = self.conn.transaction()?;
        for book in &changed {
            save_book(&tx, book)?;
        }
        Ok(tx.commit()?)
    }

    pub fn remove_from_tier_list(&self, id: &str, hash: &str) -> Result<()> {
        self.conn.execute(
            "DELETE FROM tier_books WHERE list_id = ?1 AND hash = ?2",
            [id, hash],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn store_with(hashes: &[&str]) -> Store {
        let s = Store::in_memory().unwrap();
        for h in hashes {
            s.upsert_book(h, &format!("C:/b/{h}.pdf"), "pdf", 1, 1, 1)
                .unwrap();
        }
        s
    }

    fn owned(hashes: &[&str]) -> Vec<String> {
        hashes.iter().map(|h| (*h).to_owned()).collect()
    }

    /// The hashes in one row of the only list, as shown.
    fn row(s: &Store, row: Option<i64>) -> Vec<String> {
        let books = s.tiers().unwrap().books;
        books
            .into_iter()
            .filter(|b| b.row == row)
            .map(|b| b.hash)
            .collect()
    }

    fn list_of(hashes: &[&str]) -> (Store, String) {
        let mut s = store_with(hashes);
        let id = s.create_tier_list("Fantasy", 1).unwrap().id;
        s.add_to_tier_list(&id, &owned(hashes)).unwrap();
        (s, id)
    }

    #[test]
    fn a_new_list_has_five_rows_and_no_books() {
        let s = store_with(&["a"]);
        let list = s.create_tier_list("  Fantasy ", 1).unwrap();
        assert_eq!(list.name, "Fantasy");
        let names: Vec<_> = list.rows.iter().map(|r| &*r.name).collect();
        assert_eq!(names, ["S", "A", "B", "C", "D"]);
        let all = s.tiers().unwrap();
        assert_eq!((all.lists, all.books), (vec![list], vec![]));
    }

    #[test]
    fn lists_come_by_name_ignoring_case_and_may_share_one() {
        let s = store_with(&[]);
        for name in ["beta", "Alpha", "Beta"] {
            s.create_tier_list(name, 1).unwrap();
        }
        let lists = s.tiers().unwrap().lists;
        let names: Vec<_> = lists.iter().map(|l| l.name.to_lowercase()).collect();
        assert_eq!(names, ["alpha", "beta", "beta"]);
        assert_ne!(lists[1].id, lists[2].id);
    }

    #[test]
    fn a_name_is_needed_and_has_a_limit() {
        let s = store_with(&[]);
        assert!(s.create_tier_list(" ", 1).is_err());
        assert!(s.create_tier_list(&"x".repeat(MAX_NAME + 1), 1).is_err());
        let id = s
            .create_tier_list(&"\u{e9}".repeat(MAX_NAME), 1)
            .unwrap()
            .id;
        assert!(s.rename_tier_list(&id, "").is_err());
        s.rename_tier_list(&id, "Read in 2026").unwrap();
        assert_eq!(s.tiers().unwrap().lists[0].name, "Read in 2026");
    }

    /// One row as (name, colour).
    fn look(s: &Store, n: usize) -> (String, i64) {
        let row = s.tiers().unwrap().lists[0].rows[n].clone();
        (row.name, row.colour)
    }

    /// The page sends only what was changed, so a page that has not shown
    /// another device's change yet cannot undo it.
    #[test]
    fn a_row_gets_a_name_or_a_colour_and_keeps_the_rest() {
        let (mut s, id) = list_of(&["a", "b"]);
        s.place_tier_book(&id, "a", Some(1), None).unwrap();
        let books = s.tiers().unwrap().books;
        s.change_tier_row(&id, 1, Some(" Loved "), None).unwrap();
        assert_eq!(look(&s, 0), ("Loved".to_owned(), 1));
        s.change_tier_row(&id, 1, None, Some(8)).unwrap();
        assert_eq!(look(&s, 0), ("Loved".to_owned(), 8));
        assert_eq!(look(&s, 1), ("A".to_owned(), 2));
        // No book moves, and no entry is written again for sync.
        assert_eq!(s.tiers().unwrap().books, books);
        assert_eq!(s.tiers().unwrap().lists[0].name, "Fantasy");
    }

    #[test]
    fn a_row_always_shows_a_name_and_a_known_colour() {
        let (s, id) = list_of(&[]);
        assert!(s.change_tier_row(&id, 1, Some("  "), None).is_err());
        let long = "\u{e9}".repeat(MAX_ROW_NAME + 1);
        assert!(s.change_tier_row(&id, 1, Some(&long), None).is_err());
        for colour in [0, 9, -1] {
            // All or nothing: the good name is not kept either.
            let both = s.change_tier_row(&id, 1, Some("Loved"), Some(colour));
            assert!(both.is_err(), "{colour}");
        }
        assert!(s.change_tier_row(&id, 77, Some("x"), None).is_err());
        assert!(s.change_tier_row("gone", 1, Some("x"), None).is_err());
        assert_eq!(look(&s, 0), ("S".to_owned(), 1));
        let most = "\u{e9}".repeat(MAX_ROW_NAME);
        s.change_tier_row(&id, 1, Some(&most), None).unwrap();
        assert_eq!(look(&s, 0).0, most);
    }

    /// Another device's rows arrive while this one shows the old ones: a
    /// change here keeps theirs, and every book stays in its row.
    #[test]
    fn a_row_change_keeps_the_rows_another_device_just_sent() {
        let (mut s, id) = list_of(&["a"]);
        s.place_tier_book(&id, "a", Some(2), None).unwrap();
        let mut list = s.tiers().unwrap().lists[0].clone();
        list.rows[1].name = "Good".into();
        list.rows.push(TierRow {
            id: 9,
            name: "From a newer Readmax".into(),
            colour: 12,
        });
        apply(&mut s, json!({"setTierLists": [list]}));
        s.change_tier_row(&id, 1, None, Some(5)).unwrap();
        assert_eq!(look(&s, 0), ("S".to_owned(), 5));
        assert_eq!(look(&s, 1), ("Good".to_owned(), 2));
        assert_eq!(look(&s, 5), ("From a newer Readmax".to_owned(), 12));
        assert_eq!(row(&s, Some(2)), ["a"]);
    }

    #[test]
    fn added_books_wait_under_not_ranked_in_the_order_given() {
        let mut s = store_with(&["a", "b", "c"]);
        let id = s.create_tier_list("Fantasy", 1).unwrap().id;
        assert_eq!(s.add_to_tier_list(&id, &owned(&["c", "a"])).unwrap(), 2);
        assert_eq!(s.add_to_tier_list(&id, &owned(&["b", "zz"])).unwrap(), 1);
        assert_eq!(row(&s, None), ["c", "a", "b"]);
    }

    #[test]
    fn adding_a_ranked_book_again_keeps_its_row() {
        let (mut s, id) = list_of(&["a", "b"]);
        s.place_tier_book(&id, "a", Some(1), None).unwrap();
        assert_eq!(s.add_to_tier_list(&id, &owned(&["a", "b"])).unwrap(), 0);
        assert_eq!(
            (row(&s, Some(1)), row(&s, None)),
            (owned(&["a"]), owned(&["b"]))
        );
    }

    #[test]
    fn a_book_moves_to_a_row_and_within_it() {
        let (mut s, id) = list_of(&["a", "b", "c"]);
        for h in ["a", "b", "c"] {
            s.place_tier_book(&id, h, Some(2), None).unwrap();
        }
        assert_eq!(row(&s, Some(2)), ["a", "b", "c"]);
        s.place_tier_book(&id, "c", Some(2), Some("b")).unwrap();
        assert_eq!(row(&s, Some(2)), ["a", "c", "b"]);
        s.place_tier_book(&id, "b", Some(2), Some("a")).unwrap();
        assert_eq!(row(&s, Some(2)), ["b", "a", "c"]);
        // The book it was to stand in front of has left the row meanwhile.
        s.place_tier_book(&id, "a", None, None).unwrap();
        s.place_tier_book(&id, "b", Some(2), Some("a")).unwrap();
        assert_eq!(row(&s, Some(2)), ["c", "b"]);
    }

    /// Each entry syncs with its own time, so one that was not moved must not
    /// change: it would win over a move made on another device.
    #[test]
    fn a_move_changes_no_other_entry() {
        let (mut s, id) = list_of(&["a", "b", "c"]);
        let before = s.tiers().unwrap().books;
        s.place_tier_book(&id, "c", None, Some("b")).unwrap();
        let after = s.tiers().unwrap().books;
        for old in before.iter().filter(|b| b.hash != "c") {
            assert!(after.contains(old), "{old:?} changed");
        }
        assert_eq!(row(&s, None), ["a", "c", "b"]);
    }

    #[test]
    fn a_row_keeps_its_order_when_the_gaps_run_out() {
        let (mut s, id) = list_of(&["a", "b", "c", "d"]);
        // The last book always goes second, which halves one gap each time.
        for _ in 0..60 {
            let now = row(&s, None);
            s.place_tier_book(&id, &now[3], None, Some(&now[1]))
                .unwrap();
            let expected = [&now[0], &now[3], &now[1], &now[2]].map(String::as_str);
            assert_eq!(row(&s, None), expected);
        }
    }

    /// Two devices can give two books one spot.
    #[test]
    fn a_book_goes_between_two_with_the_same_spot() {
        let (mut s, id) = list_of(&["a", "b", "c"]);
        s.conn
            .execute("UPDATE tier_books SET spot = 5", [])
            .unwrap();
        assert_eq!(row(&s, None), ["a", "b", "c"]);
        s.place_tier_book(&id, "c", None, Some("b")).unwrap();
        assert_eq!(row(&s, None), ["a", "c", "b"]);
    }

    #[test]
    fn a_row_or_list_or_book_that_is_not_there_is_refused() {
        let (mut s, id) = list_of(&["a"]);
        assert!(s.place_tier_book(&id, "a", Some(77), None).is_err());
        assert!(s.place_tier_book(&id, "zz", Some(1), None).is_err());
        assert!(s.place_tier_book("gone", "a", Some(1), None).is_err());
        assert!(s.add_to_tier_list("gone", &owned(&["a"])).is_err());
        assert!(s.rename_tier_list("gone", "x").is_err());
        assert_eq!(row(&s, None), ["a"]);
    }

    /// Another device made it, or one with rows this version does not know.
    #[test]
    fn a_book_in_an_unknown_row_is_kept_and_can_be_moved() {
        let (mut s, id) = list_of(&["a"]);
        s.conn
            .execute("UPDATE tier_books SET row = 77", [])
            .unwrap();
        assert_eq!(row(&s, Some(77)), ["a"]);
        s.place_tier_book(&id, "a", Some(1), None).unwrap();
        assert_eq!(row(&s, Some(1)), ["a"]);
    }

    #[test]
    fn a_book_that_leaves_the_library_stays_with_its_title_and_author() {
        let (mut s, id) = list_of(&["a", "b"]);
        s.set_book_meta("a", Some("Dune"), Some("Herbert")).unwrap();
        s.place_tier_book(&id, "a", Some(1), None).unwrap();
        s.delete_book("a", 5).unwrap();
        let books = s.tiers().unwrap().books;
        let a = books.iter().find(|b| b.hash == "a").unwrap();
        assert_eq!(
            (a.row, &*a.title, a.author.as_deref()),
            (Some(1), "Dune", Some("Herbert"))
        );
        // It can still be ranked, and keeps what was noted.
        s.place_tier_book(&id, "a", Some(3), None).unwrap();
        let books = s.tiers().unwrap().books;
        let a = books.iter().find(|b| b.hash == "a").unwrap();
        assert_eq!((a.row, &*a.title), (Some(3), "Dune"));
    }

    /// As the library shows it: your name, the book's, or the file's.
    #[test]
    fn the_noted_title_is_the_one_shown() {
        let mut s = store_with(&["a", "b", "c"]);
        s.set_book_meta("a", Some("Own"), None).unwrap();
        s.set_custom_title("a", Some("Mine")).unwrap();
        s.set_book_meta("b", Some("Own"), None).unwrap();
        let id = s.create_tier_list("Fantasy", 1).unwrap().id;
        s.add_to_tier_list(&id, &owned(&["a", "b", "c"])).unwrap();
        let titles: Vec<_> = s
            .tiers()
            .unwrap()
            .books
            .into_iter()
            .map(|b| b.title)
            .collect();
        assert_eq!(titles, ["Mine", "Own", "c"]);
    }

    #[test]
    fn deleting_a_list_leaves_the_books_and_other_lists() {
        let (mut s, id) = list_of(&["a", "b"]);
        let other = s.create_tier_list("Other", 1).unwrap().id;
        s.add_to_tier_list(&other, &owned(&["a"])).unwrap();
        s.delete_tier_list(&id).unwrap();
        let left = s.tiers().unwrap();
        assert_eq!((left.lists.len(), left.books.len()), (1, 1));
        assert_eq!(left.books[0].list, other);
        assert_eq!(s.all_books().unwrap().len(), 2);
        s.remove_from_tier_list(&other, "a").unwrap();
        assert!(s.tiers().unwrap().books.is_empty());
        assert_eq!(s.all_books().unwrap().len(), 2);
    }

    #[test]
    fn a_list_and_all_lists_have_a_limit_and_refuse_all_or_nothing() {
        let hashes: Vec<String> = (0..=MAX_IN_LIST).map(|i| format!("h{i:04}")).collect();
        let mut s = store_with(&hashes.iter().map(String::as_str).collect::<Vec<_>>());
        let id = s.create_tier_list("Full", 1).unwrap().id;
        let error = s.add_to_tier_list(&id, &hashes).unwrap_err().to_string();
        assert!(error.contains("200") && error.contains("Full"), "{error}");
        assert!(s.tiers().unwrap().books.is_empty());
        assert_eq!(s.add_to_tier_list(&id, &hashes[1..]).unwrap(), MAX_IN_LIST);
        assert!(s.add_to_tier_list(&id, &hashes[..1]).is_err());

        for n in 2..=MAX_IN_ALL / MAX_IN_LIST {
            let id = s.create_tier_list(&format!("List {n}"), 1).unwrap().id;
            s.add_to_tier_list(&id, &hashes[1..]).unwrap();
        }
        let id = s.create_tier_list("One more", 1).unwrap().id;
        let error = s
            .add_to_tier_list(&id, &hashes[..1])
            .unwrap_err()
            .to_string();
        assert!(error.contains("2,000"), "{error}");
        assert_eq!(s.tiers().unwrap().books.len(), MAX_IN_ALL);
    }

    fn apply(s: &mut Store, changes: serde_json::Value) {
        let changes: LibraryChanges = serde_json::from_value(changes).unwrap();
        s.apply_library(&changes, 5).unwrap();
    }

    /// Through JSON, as the page sends and reads it.
    #[test]
    fn lists_travel_whole_with_books_that_are_not_here() {
        let (mut from, id) = list_of(&["a", "b"]);
        from.place_tier_book(&id, "a", Some(1), None).unwrap();
        let sent = serde_json::to_value(from.library_state().unwrap()).unwrap();
        let mut to = store_with(&["b"]);
        apply(
            &mut to,
            json!({"setTierLists": sent["tierLists"], "setTierBooks": sent["tierBooks"]}),
        );
        assert_eq!(to.tiers().unwrap(), from.tiers().unwrap());
        // Again: nothing doubles, and a change replaces the entry.
        let mut moved = sent["tierBooks"].clone();
        moved[0]["row"] = json!(2);
        apply(&mut to, json!({"setTierBooks": moved}));
        assert_eq!(to.tiers().unwrap().books.len(), 2);
        assert_eq!(row(&to, Some(2)).len(), 1);

        // Books of a list that is not here have nowhere to go.
        let mut empty = store_with(&[]);
        apply(&mut empty, json!({"setTierBooks": sent["tierBooks"]}));
        assert_eq!(empty.tiers().unwrap(), Tiers::default());
    }

    #[test]
    fn renaming_a_list_from_another_device_keeps_its_books() {
        let (mut s, id) = list_of(&["a"]);
        let rows = s.tiers().unwrap().lists[0].rows.clone();
        apply(
            &mut s,
            json!({"setTierLists": [{"id": id, "name": "New", "rows": rows}]}),
        );
        assert_eq!(s.tiers().unwrap().lists[0].name, "New");
        assert_eq!(row(&s, None), ["a"]);
        apply(
            &mut s,
            json!({"removeTierBooks": [{"list": id, "hash": "a"}]}),
        );
        assert!(row(&s, None).is_empty());
        apply(&mut s, json!({"removeTierLists": [id]}));
        assert!(s.tiers().unwrap().lists.is_empty());
    }
}
