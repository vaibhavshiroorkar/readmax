//! Reading positions as sync sees them. Each device publishes its own page
//! turns (device IS NULL) to its file in the user's Drive, and applies other
//! devices' positions when they are newer (docs/superpowers/specs/
//! 2026-12-14-sync-design.md). The page does the Drive calls.

use super::Store;
use super::books::{locator_from_json, locator_to_json};
use crate::books::models::Locator;
use rusqlite::params;
use serde::{Deserialize, Serialize};

/// One book's place, as it travels between devices.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncedPosition {
    pub hash: String,
    pub locator: Locator,
    /// When the page turn happened, in Unix ms, on the device that made it.
    pub updated_at: i64,
    /// The device that turned the page. Never this device's own id.
    pub device: String,
}

/// One of this device's own page turns, for its file in Drive.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnPosition {
    pub hash: String,
    pub locator: Locator,
    pub updated_at: i64,
}

impl Store {
    /// This device's own page turns, for its file in Drive. Positions taken
    /// from other devices stay out: their own files already carry them.
    pub fn own_positions(&self) -> rusqlite::Result<Vec<OwnPosition>> {
        let mut stmt = self.conn.prepare(
            "SELECT hash, locator, updated_at FROM positions WHERE device IS NULL ORDER BY hash",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get(2)?))
        })?;
        rows.map(|row| {
            let (hash, json, updated_at) = row?;
            Ok(OwnPosition {
                hash,
                locator: locator_from_json(&json)?,
                updated_at,
            })
        })
        .collect()
    }

    /// Takes each position that is newer than this device's, for a book in
    /// this library. Returns the hashes that moved. A tie keeps the local
    /// place, so applying the same file twice changes nothing.
    pub fn apply_positions(&self, positions: &[SyncedPosition]) -> rusqlite::Result<Vec<String>> {
        let tx = self.conn.unchecked_transaction()?;
        let mut moved = Vec::new();
        {
            let mut stmt = tx.prepare(
                "INSERT INTO positions (hash, locator, updated_at, device)
                 SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM books WHERE hash = ?1)
                 ON CONFLICT(hash) DO UPDATE SET
                    locator = excluded.locator,
                    updated_at = excluded.updated_at,
                    device = excluded.device
                 WHERE excluded.updated_at > positions.updated_at",
            )?;
            for p in positions {
                let json = locator_to_json(&p.locator)?;
                if stmt.execute(params![p.hash, json, p.updated_at, p.device])? > 0 {
                    moved.push(p.hash.clone());
                }
            }
        }
        tx.commit()?;
        Ok(moved)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn page(index: u32) -> Locator {
        Locator::Page {
            index,
            total: 100,
            fraction: f64::from(index) / 100.0,
        }
    }

    fn remote(hash: &str, index: u32, at: i64) -> SyncedPosition {
        SyncedPosition {
            hash: hash.into(),
            locator: page(index),
            updated_at: at,
            device: "phone".into(),
        }
    }

    fn store_with(hashes: &[&str]) -> Store {
        let s = Store::in_memory().unwrap();
        for h in hashes {
            s.upsert_book(h, &format!("{h}.pdf"), "pdf", 1, 1, 1)
                .unwrap();
        }
        s
    }

    #[test]
    fn a_newer_remote_position_wins_and_remembers_its_device() {
        let s = store_with(&["a"]);
        s.save_position("a", &page(10), 100).unwrap();
        assert_eq!(s.apply_positions(&[remote("a", 60, 200)]).unwrap(), ["a"]);
        let p = s.position("a").unwrap().unwrap();
        assert_eq!((p.locator, p.updated_at), (page(60), 200));
        assert_eq!(p.device.as_deref(), Some("phone"));
    }

    #[test]
    fn an_older_or_equal_remote_position_changes_nothing() {
        let s = store_with(&["a"]);
        s.save_position("a", &page(10), 100).unwrap();
        let moved = s
            .apply_positions(&[remote("a", 60, 99), remote("a", 70, 100)])
            .unwrap();
        assert!(moved.is_empty());
        assert_eq!(s.position("a").unwrap().unwrap().locator, page(10));
    }

    #[test]
    fn a_book_this_device_never_opened_takes_the_remote_place() {
        let s = store_with(&["a"]);
        assert_eq!(s.apply_positions(&[remote("a", 5, 1)]).unwrap(), ["a"]);
    }

    #[test]
    fn a_book_not_in_this_library_is_skipped() {
        let s = store_with(&[]);
        assert!(
            s.apply_positions(&[remote("gone", 5, 1)])
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn only_this_devices_page_turns_are_published() {
        let s = store_with(&["mine", "theirs"]);
        s.save_position("mine", &page(3), 10).unwrap();
        s.apply_positions(&[remote("theirs", 4, 20)]).unwrap();
        let own = OwnPosition {
            hash: "mine".into(),
            locator: page(3),
            updated_at: 10,
        };
        assert_eq!(s.own_positions().unwrap(), [own]);
    }

    #[test]
    fn a_page_turn_here_makes_the_position_this_devices_again() {
        let s = store_with(&["a"]);
        s.apply_positions(&[remote("a", 4, 20)]).unwrap();
        s.save_position("a", &page(5), 30).unwrap();
        assert_eq!(s.position("a").unwrap().unwrap().device, None);
        assert_eq!(s.own_positions().unwrap().len(), 1);
    }
}
